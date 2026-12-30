import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/finance/shareholders/ownership", {
    method: "PUT",
    body,
  });
}
