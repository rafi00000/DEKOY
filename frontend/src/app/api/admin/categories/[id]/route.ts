import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  return proxyAdminRequest(`/admin/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
    revalidateCatalog: true,
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json().catch(() => undefined);
  return proxyAdminRequest(`/admin/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
    body,
    revalidateCatalog: true,
  });
}
