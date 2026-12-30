import { Suspense } from "react";
import type { Metadata } from "next";
import { CatalogExplorer } from "@/components/product/CatalogExplorer";
import { ProductSkeletonGrid } from "@/components/product/ProductCardSkeleton";
import { getCategories, getProducts } from "@/services/catalogService";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const [products, categories] = await Promise.all([
    getProducts(),
    getCategories(),
  ]);

  return (
    <div className="page-container py-10 md:py-14">
      <div className="mb-8">
        <p className="eyebrow eyebrow-tick mb-2">Catalog Search</p>
        <h1 className="section-heading text-3xl sm:text-4xl">
          {q ? `Results for “${q}”` : "Search DEKOY"}
        </h1>
      </div>

      <Suspense fallback={<ProductSkeletonGrid />}>
        <CatalogExplorer
          products={products}
          categories={categories}
          initialQuery={q}
        />
      </Suspense>
    </div>
  );
}
