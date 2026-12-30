import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { AdminCatalogOrgManager } from "@/components/admin/AdminCatalogOrgManager";
import { EmptyState } from "@/components/ui/EmptyState";
import type { CategoryDTO, CollectionDTO } from "@/types/storefront";

export const dynamic = "force-dynamic";

export default async function AdminCollectionsPage() {
  const admin = await requireAdmin();
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Start your DEKOY backend server and sign in to manage categories and collections."
      />
    );
  }

  let categories: CategoryDTO[] = [];
  let collections: CollectionDTO[] = [];
  let failed = false;

  try {
    const base = getBackendApiUrl();
    const headers = { Authorization: `Bearer ${admin.backendToken}` };
    const [catRes, colRes] = await Promise.all([
      fetch(`${base}/admin/categories`, { headers, cache: "no-store" }),
      fetch(`${base}/admin/collections`, { headers, cache: "no-store" }),
    ]);
    if (!catRes.ok || !colRes.ok) failed = true;
    else {
      categories = await catRes.json();
      collections = await colRes.json();
    }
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

  return (
    <AdminCatalogOrgManager
      initialCategories={categories}
      initialCollections={collections}
    />
  );
}
