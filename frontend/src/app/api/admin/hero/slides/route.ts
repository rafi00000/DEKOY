import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { connectToDatabase } from "@/lib/mongodb";
import { HeroSlideModel } from "@/models/HeroSlide";
import { getAdminHeroData, revalidateHeroCache } from "@/services/heroService";
import { heroSlideInputSchema } from "@/validations/hero";

export const runtime = "nodejs";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const data = await getAdminHeroData(admin.backendToken);
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  if (isBackendApiConfigured() && admin.backendToken) {
    const res = await fetch(`${getBackendApiUrl()}/admin/hero/slides`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${admin.backendToken}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) return NextResponse.json(data, { status: res.status });
    revalidateHeroCache();
    return NextResponse.json(data, { status: 201 });
  }

  const parsed = heroSlideInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Validation failed", errors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectToDatabase();
  const lastSlide = await HeroSlideModel.findOne({})
    .sort({ sortOrder: -1 })
    .select({ sortOrder: 1 })
    .lean<{ sortOrder?: number } | null>();

  const nextOrder = (lastSlide?.sortOrder ?? -1) + 1;

  const created = await HeroSlideModel.create({
    ...parsed.data,
    startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
    endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
    sortOrder: nextOrder,
    createdBy: admin.id,
    updatedBy: admin.id,
  });

  revalidateHeroCache();
  return NextResponse.json({ id: created._id.toString() }, { status: 201 });
}
