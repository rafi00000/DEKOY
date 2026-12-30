import { Suspense } from "react";
import type { Metadata } from "next";
import { CatalogExplorer } from "@/components/product/CatalogExplorer";
import { ProductSkeletonGrid } from "@/components/product/ProductCardSkeleton";
import { getCategories, getProducts } from "@/services/catalogService";

export const metadata: Metadata = {
  title: "Shop All",
  description:
    "Browse DEKOY menswear hoodies, breathable shirts, polos, and contemporary essentials.",
};

export default async function ShopPage() {
  const [products, categories] = await Promise.all([
    getProducts(),
    getCategories(),
  ]);

  return (
    <div className="page-container py-10 md:py-14">
      <div className="mb-8 rounded-3xl bg-sage/45 p-6 sm:p-10">
        <p className="eyebrow eyebrow-tick mb-2">The Full Edit</p>
        <h1 className="section-heading text-3xl sm:text-4xl lg:text-5xl">
          Shop All Pieces
        </h1>
        <p className="mt-2.5 max-w-xl text-sm text-ink-muted sm:text-base">
          Tailored menswear staples — heavyweight hoodies, airy linen-cotton shirts, and structured polos — alongside expanding womenswear and everyday essentials.
        </p>
      </div>

      <Suspense fallback={<ProductSkeletonGrid />}>
        <CatalogExplorer products={products} categories={categories} />
      </Suspense>
    </div>
  );
}
