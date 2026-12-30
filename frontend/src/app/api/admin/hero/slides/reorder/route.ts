import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { connectToDatabase } from "@/lib/mongodb";
import { HeroSlideModel } from "@/models/HeroSlide";
import { revalidateHeroCache } from "@/services/heroService";
import { reorderSlidesSchema } from "@/validations/hero";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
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
    const res = await fetch(`${getBackendApiUrl()}/admin/hero/slides/reorder`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${admin.backendToken}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) return NextResponse.json(data, { status: res.status });
    revalidateHeroCache();
    return NextResponse.json(data);
  }

  const parsed = reorderSlidesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid order payload" }, { status: 400 });
  }

  const ids = parsed.data.orderedIds;
  if (ids.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    return NextResponse.json({ message: "Invalid slide ID in list" }, { status: 400 });
  }

  await connectToDatabase();
  await HeroSlideModel.bulkWrite(
    ids.map((id, idx) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(id) },
        update: { $set: { sortOrder: idx, updatedBy: admin.id } },
      },
    }))
  );

  revalidateHeroCache();
  return NextResponse.json({ ok: true });
}
