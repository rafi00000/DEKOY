import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { connectToDatabase } from "@/lib/mongodb";
import { HeroSettingsModel } from "@/models/HeroSettings";
import { revalidateHeroCache } from "@/services/heroService";
import { heroSettingsInputSchema } from "@/validations/hero";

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
    const res = await fetch(`${getBackendApiUrl()}/admin/hero/settings`, {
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

  const parsed = heroSettingsInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Validation failed", errors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectToDatabase();
  await HeroSettingsModel.findOneAndUpdate(
    { key: "default" },
    { $set: { ...parsed.data, key: "default", updatedBy: admin.id } },
    { upsert: true, new: true, runValidators: true }
  );

  revalidateHeroCache();
  return NextResponse.json({ ok: true });
}
