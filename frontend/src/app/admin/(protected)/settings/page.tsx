import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { AdminSettingsManager } from "@/components/admin/AdminSettingsManager";
import { AdminDangerZone } from "@/components/admin/AdminDangerZone";
import { EmptyState } from "@/components/ui/EmptyState";
import type { SiteSettingsDTO } from "@/types/storefront";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Start your DEKOY backend server and sign in to update storefront settings."
      />
    );
  }

  let settings: SiteSettingsDTO | null = null;
  try {
    const res = await fetch(`${getBackendApiUrl()}/admin/settings`, {
      headers: { Authorization: `Bearer ${admin.backendToken}` },
      cache: "no-store",
    });
    if (res.ok) settings = await res.json();
  } catch {
    settings = null;
  }

  if (!settings) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Could not reach DEKOY backend"
        description="Verify the backend server is running and connected to MongoDB."
      />
    );
  }

  return (
    <div className="space-y-10">
      <AdminSettingsManager initialSettings={settings} />
      <AdminDangerZone />
    </div>
  );
}
