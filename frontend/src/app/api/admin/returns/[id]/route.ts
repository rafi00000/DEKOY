import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  return proxyAdminRequest(`/admin/returns/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
  });
}
