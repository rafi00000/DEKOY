import { Database } from "lucide-react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { AdminProductsManager } from "@/components/admin/AdminProductsManager";
import { EmptyState } from "@/components/ui/EmptyState";
import type {
  CategoryDTO,
  CollectionDTO,
  ProductDTO,
  SiteSettingsDTO,
  SizeGuideDTO,
} from "@/types/storefront";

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
  let sizeGuides: SizeGuideDTO[] = [];
  let errorDetail = "";

  try {
    const base = getBackendApiUrl();
    const headers = { Authorization: `Bearer ${admin.backendToken}` };
    const [pRes, cRes, colRes, sRes] = await Promise.all([
      fetch(`${base}/admin/products`, { headers, cache: "no-store" }),
      fetch(`${base}/admin/categories`, { headers, cache: "no-store" }),
      fetch(`${base}/admin/collections`, { headers, cache: "no-store" }),
      fetch(`${base}/admin/settings`, { headers, cache: "no-store" }),
    ]);
    if (pRes.status === 401 || cRes.status === 401 || pRes.status === 403 || cRes.status === 403) {
      redirect("/admin/login?reason=session-expired");
    }
    if (!pRes.ok || !cRes.ok) {
      errorDetail = `Backend responded with HTTP ${!pRes.ok ? pRes.status : cRes.status}.`;
    } else {
      products = await pRes.json();
      categories = await cRes.json();
      collections = colRes.ok ? await colRes.json() : [];
      if (sRes.ok) {
        const settings = (await sRes.json()) as SiteSettingsDTO;
        sizeGuides = settings.sizeGuides ?? [];
      }
    }
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      typeof (err as { digest?: unknown }).digest === "string" &&
      (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
    ) {
      throw err;
    }
    errorDetail = "Verify the backend server is running and connected to MongoDB.";
  }

  if (errorDetail) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Could not load products from DEKOY backend"
        description={errorDetail}
      />
    );
  }

  return (
    <AdminProductsManager
      initialProducts={products}
      categories={categories}
      collections={collections}
      sizeGuides={sizeGuides}
    />
  );
}
