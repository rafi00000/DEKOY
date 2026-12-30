import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function POST() {
  return proxyAdminRequest("/admin/system/database/backup", {
    method: "POST",
  });
}
