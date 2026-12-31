import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  return proxyAdminRequest("/admin/media/confirm", { method: "POST", body });
}
