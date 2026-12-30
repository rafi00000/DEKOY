import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { revalidateCatalogCache } from "@/services/catalogService";
import { revalidateHeroCache } from "@/services/heroService";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (request.headers.get("x-requested-with") !== "DEKOY-Admin") {
    return NextResponse.json({ message: "Invalid security header" }, { status: 403 });
  }
  if (!isBackendApiConfigured() || !admin.backendToken) {
    return NextResponse.json(
      { message: "Backend API is not configured." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const res = await fetch(`${getBackendApiUrl()}/admin/system/database/reset`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${admin.backendToken}`,
      "X-Requested-With": "DEKOY-Admin",
    },
    body: JSON.stringify(body ?? {}),
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({ message: "Reset failed" }));

  if (res.ok) {
    // Invalidate all Next.js storefront & admin caches after verified database reset
    revalidateCatalogCache();
    revalidateHeroCache();
    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
  }

  return NextResponse.json(data, { status: res.status });
}
