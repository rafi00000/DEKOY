import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET() {
  return proxyAdminRequest("/admin/system/database/reset-info");
}
