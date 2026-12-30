import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { getSiteSettings } from "@/services/catalogService";
import { AdminOrdersManager, type AdminOrder } from "@/components/admin/AdminOrdersManager";
import { EmptyState } from "@/components/ui/EmptyState";
import type { SiteSettingsDTO } from "@/types/storefront";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const admin = await requireAdmin();
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Start your DEKOY backend server and sign in to view and manage COD orders."
      />
    );
  }

  let orders: AdminOrder[] = [];
  let siteSettings: SiteSettingsDTO | null = null;
  let failed = false;

  try {
    const [res, settings] = await Promise.all([
      fetch(`${getBackendApiUrl()}/admin/orders`, {
        headers: { Authorization: `Bearer ${admin.backendToken}` },
        cache: "no-store",
      }),
      getSiteSettings().catch(() => null),
    ]);
    siteSettings = settings;
    if (!res.ok) failed = true;
    else orders = await res.json();
  } catch {
    failed = true;
  }

  if (failed) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Could not reach DEKOY backend"
        description="Verify the backend server is running and connected to MongoDB."
      />
    );
  }

  return <AdminOrdersManager initialOrders={orders} siteSettings={siteSettings} />;
}
