import { requireAdmin } from "@/lib/auth";
import { AdminSecurityClient } from "@/components/admin/AdminSecurityClient";

export const dynamic = "force-dynamic";

export default async function AdminSettingsSecurityPage() {
  const admin = await requireAdmin();
  return <AdminSecurityClient adminEmail={admin?.email ?? "admin@dekoybd.com"} />;
}
