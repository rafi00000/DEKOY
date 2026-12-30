import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { AdminProductsManager } from "@/components/admin/AdminProductsManager";
import { EmptyState } from "@/components/ui/EmptyState";
import type { CategoryDTO, CollectionDTO, ProductDTO } from "@/types/storefront";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const admin = await requireAdmin();
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Start your DEKOY backend server (NEXT_PUBLIC_API_URL) and sign in to manage products and variant inventory."
      />
    );
  }

  let products: ProductDTO[] = [];
  let categories: CategoryDTO[] = [];
  let collections: CollectionDTO[] = [];
  let failed = false;

  try {
    const base = getBackendApiUrl();
    const headers = { Authorization: `Bearer ${admin.backendToken}` };
    const [pRes, cRes, colRes] = await Promise.all([
      fetch(`${base}/admin/products`, { headers, cache: "no-store" }),
      fetch(`${base}/admin/categories`, { headers, cache: "no-store" }),
      fetch(`${base}/admin/collections`, { headers, cache: "no-store" }),
    ]);
    if (!pRes.ok || !cRes.ok) failed = true;
    else {
      products = await pRes.json();
      categories = await cRes.json();
      collections = colRes.ok ? await colRes.json() : [];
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
    <AdminProductsManager
      initialProducts={products}
      categories={categories}
      collections={collections}
    />
  );
}
