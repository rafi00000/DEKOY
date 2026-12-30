import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/products/bulk-status", {
    method: "PATCH",
    body,
    revalidateCatalog: true,
  });
}
