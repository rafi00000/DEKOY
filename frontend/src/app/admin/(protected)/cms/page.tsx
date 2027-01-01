import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { AdminCmsManager } from "@/components/admin/AdminCmsManager";
import { EmptyState } from "@/components/ui/EmptyState";
import type { CollectionDTO, SiteSettingsDTO } from "@/types/storefront";

export const dynamic = "force-dynamic";

export default async function AdminCmsHubPage() {
  const admin = await requireAdmin();
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Start your DEKOY backend server and sign in to manage storefront CMS settings."
      />
    );
  }

  let settings: SiteSettingsDTO | null = null;
  let collections: CollectionDTO[] = [];
  try {
    const base = getBackendApiUrl();
    const headers = { Authorization: `Bearer ${admin.backendToken}` };
    const [settingsRes, colsRes] = await Promise.all([
      fetch(`${base}/admin/settings`, { headers, cache: "no-store" }),
      fetch(`${base}/admin/collections`, { headers, cache: "no-store" }),
    ]);
    if (settingsRes.ok) settings = await settingsRes.json();
    if (colsRes.ok) collections = await colsRes.json();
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

  return <AdminCmsManager initialSettings={settings} collections={collections} />;
}
