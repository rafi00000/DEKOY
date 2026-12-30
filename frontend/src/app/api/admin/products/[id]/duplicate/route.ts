import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyAdminRequest(`/admin/products/${encodeURIComponent(id)}/duplicate`, {
    method: "POST",
    revalidateCatalog: true,
  });
}
