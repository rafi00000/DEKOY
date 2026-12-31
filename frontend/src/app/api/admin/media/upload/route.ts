import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { isCloudinaryConfigured, uploadImageBuffer } from "@/lib/cloudinary";
import { connectToDatabase } from "@/lib/mongodb";
import { MediaModel } from "@/models/Media";

export const runtime = "nodejs";

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

const PRESET_FOLDER_MAP: Record<string, string> = {
  product: "products",
  hero_desktop: "hero",
  hero_mobile: "hero",
  category: "categories",
  collection: "collections",
  banner: "banners",
  return_evidence: "returns",
};

function hasValidImageMagic(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png")
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "image/webp")
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  return false;
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const preset = String(formData.get("preset") || "product");
  const originalBytes = Number(formData.get("originalBytes") || 0);
  const alt = String(formData.get("alt") || "");

  if (!(file instanceof File)) {
    return NextResponse.json({ message: "Image file is required" }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json(
      { message: "Only JPG, JPEG, PNG, and WebP images are permitted." },
      { status: 400 }
    );
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { message: "Image must be between 1 byte and 15 MB." },
      { status: 400 }
    );
  }

  // Primary path: Express backend with Sharp adaptive WebP optimization
  if (isBackendApiConfigured() && admin.backendToken) {
    const forwardForm = new FormData();
    forwardForm.append("file", file);
    forwardForm.append("preset", preset);
    if (originalBytes > 0) forwardForm.append("originalBytes", String(originalBytes));
    if (alt) forwardForm.append("alt", alt);

    const res = await fetch(`${getBackendApiUrl()}/admin/media/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${admin.backendToken}` },
      body: forwardForm,
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  }

  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      { message: "Cloudinary is not configured on the server." },
      { status: 503 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (!hasValidImageMagic(buffer, file.type)) {
    return NextResponse.json(
      { message: "File contents do not match declared image type." },
      { status: 400 }
    );
  }

  const folderSuffix = PRESET_FOLDER_MAP[preset] || "products";
  const uploaded = await uploadImageBuffer(buffer, folderSuffix);
  await connectToDatabase();
  await MediaModel.create({
    publicId: uploaded.publicId,
    secureUrl: uploaded.secureUrl,
    folder: `dekoy/${folderSuffix}`,
    width: uploaded.width,
    height: uploaded.height,
    format: uploaded.format,
    bytes: uploaded.bytes,
    uploadedBy: admin.id,
  });

  const savingsPercent =
    originalBytes > 0
      ? Math.max(0, Math.round(((originalBytes - uploaded.bytes) / originalBytes) * 100))
      : 0;

  return NextResponse.json(
    { ...uploaded, originalBytes: originalBytes || uploaded.bytes, savingsPercent, verified: true },
    { status: 201 }
  );
}
