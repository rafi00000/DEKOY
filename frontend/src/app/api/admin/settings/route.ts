import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET() {
  return proxyAdminRequest("/admin/settings");
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/settings", {
    method: "PATCH",
    body,
    revalidateCatalog: true,
  });
}
