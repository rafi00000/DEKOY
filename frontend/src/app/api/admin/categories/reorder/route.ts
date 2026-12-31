import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/categories/reorder", {
    method: "PATCH",
    body,
    revalidateCatalog: true,
  });
}
