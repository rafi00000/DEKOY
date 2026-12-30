import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  return proxyAdminRequest(`/admin/returns/${encodeURIComponent(id)}/inspect`, {
    method: "POST",
    body,
    revalidateCatalog: true,
  });
}
