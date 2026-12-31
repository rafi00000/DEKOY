import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyAdminRequest(`/admin/collections/${encodeURIComponent(id)}/products`);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  return proxyAdminRequest(`/admin/collections/${encodeURIComponent(id)}/products`, {
    method: "PUT",
    body,
    revalidateCatalog: true,
  });
}
