import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  return proxyAdminRequest(`/admin/orders/${encodeURIComponent(id)}/quick-return`, {
    method: "POST",
    body,
    revalidateCatalog: true,
  });
}
