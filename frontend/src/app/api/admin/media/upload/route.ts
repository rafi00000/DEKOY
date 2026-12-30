import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { isCloudinaryConfigured, uploadImageBuffer } from "@/lib/cloudinary";
import { connectToDatabase } from "@/lib/mongodb";
import { MediaModel } from "@/models/Media";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

function hasValidImageMagic(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png")
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "image/webp")
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (mime === "image/avif")
    return buf.subarray(4, 8).toString("ascii") === "ftyp";
  return false;
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ message: "Image file is required" }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json(
      { message: "Only JPEG, PNG, WebP, and AVIF images are allowed." },
      { status: 400 }
    );
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { message: "Image must be between 1 byte and 5 MB." },
      { status: 400 }
    );
  }

  if (isBackendApiConfigured() && admin.backendToken) {
    const forwardForm = new FormData();
    forwardForm.append("file", file);
    const res = await fetch(`${getBackendApiUrl()}/admin/media/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${admin.backendToken}` },
      body: forwardForm,
    });
    const data = await res.json();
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

  const uploaded = await uploadImageBuffer(buffer, "hero");
  await connectToDatabase();
  await MediaModel.create({
    publicId: uploaded.publicId,
    secureUrl: uploaded.secureUrl,
    folder: "dekoy/hero",
    width: uploaded.width,
    height: uploaded.height,
    format: uploaded.format,
    bytes: uploaded.bytes,
    uploadedBy: admin.id,
  });

  return NextResponse.json(uploaded, { status: 201 });
}
