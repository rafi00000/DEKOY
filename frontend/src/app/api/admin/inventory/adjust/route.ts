import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/inventory/adjust", {
    method: "POST",
    body,
    revalidateCatalog: true,
  });
}
