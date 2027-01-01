import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { revalidateCatalogCache } from "@/services/catalogService";

export async function proxyAdminRequest(
  path: string,
  options: { method?: string; body?: unknown; revalidateCatalog?: boolean } = {}
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (!isBackendApiConfigured() || !admin.backendToken) {
    return NextResponse.json(
      { message: "Backend API is not configured or session has no backend token." },
      { status: 503 }
    );
  }

  const res = await fetch(`${getBackendApiUrl()}${path}`, {
    method: options.method ?? "GET",
    headers: {
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${admin.backendToken}`,
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const data = await res.json().catch(() => ({}));
  if (res.ok && options.revalidateCatalog) {
    revalidateCatalogCache();
  }
  return NextResponse.json(data, {
    status: res.status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
