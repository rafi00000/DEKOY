import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { connectToDatabase } from "@/lib/mongodb";
import { HeroSlideModel } from "@/models/HeroSlide";
import { revalidateHeroCache } from "@/services/heroService";
import { heroSlideInputSchema } from "@/validations/hero";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  if (isBackendApiConfigured() && admin.backendToken) {
    const res = await fetch(`${getBackendApiUrl()}/admin/hero/slides/${encodeURIComponent(id)}`, {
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

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Invalid slide ID" }, { status: 400 });
  }

  const parsed = heroSlideInputSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Validation failed", errors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectToDatabase();
  const updatePayload: Record<string, unknown> = {
    ...parsed.data,
    updatedBy: admin.id,
  };
  if (parsed.data.startsAt !== undefined) {
    updatePayload.startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;
  }
  if (parsed.data.endsAt !== undefined) {
    updatePayload.endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
  }

  const updated = await HeroSlideModel.findByIdAndUpdate(
    id,
    { $set: updatePayload },
    { new: true, runValidators: true }
  );
  if (!updated) {
    return NextResponse.json({ message: "Slide not found" }, { status: 404 });
  }

  revalidateHeroCache();
  return NextResponse.json({ ok: true, id: updated._id.toString() });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (isBackendApiConfigured() && admin.backendToken) {
    const res = await fetch(`${getBackendApiUrl()}/admin/hero/slides/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${admin.backendToken}` },
    });
    const data = await res.json();
    if (!res.ok) return NextResponse.json(data, { status: res.status });
    revalidateHeroCache();
    return NextResponse.json(data);
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Invalid slide ID" }, { status: 400 });
  }

  await connectToDatabase();
  const deleted = await HeroSlideModel.findByIdAndDelete(id);
  if (!deleted) {
    return NextResponse.json({ message: "Slide not found" }, { status: 404 });
  }

  revalidateHeroCache();
  return NextResponse.json({ ok: true });
}
