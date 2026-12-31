import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  return proxyAdminRequest(`/admin/customers/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body,
  });
}
