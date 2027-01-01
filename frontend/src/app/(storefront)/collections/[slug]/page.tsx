import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogExplorer } from "@/components/product/CatalogExplorer";
import { ProductSkeletonGrid } from "@/components/product/ProductCardSkeleton";
import {
  selectBestSellers,
  selectNewArrivals,
  selectSeasonalArchive,
} from "@/lib/catalogSelections";
import {
  getCategories,
  getCollections,
  getProducts,
} from "@/services/catalogService";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [collections, categories] = await Promise.all([
    getCollections(),
    getCategories(),
  ]);
  const col = collections.find((c) => c.slug === slug);
  const cat = categories.find((c) => c.slug === slug);
  const title = col?.seo?.title || cat?.seo?.title || col?.name || cat?.name || "Collection";
  return {
    title,
    description: col?.seo?.description || cat?.seo?.description || col?.description || cat?.description || `Explore ${title} at DEKOY.`,
  };
}

export default async function CollectionSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [collections, categories, allProducts] = await Promise.all([
    getCollections(),
    getCategories(),
    getProducts(),
  ]);

  const col = collections.find((c) => c.slug === slug);
  const cat = categories.find((c) => c.slug === slug);

  if (!col && !cat) {
    notFound();
  }

  const scopedProducts = cat
    ? allProducts.filter((p) => p.categorySlug === cat.slug)
    : slug === "new-arrivals"
      ? selectNewArrivals(allProducts)
      : slug === "best-sellers"
        ? selectBestSellers(allProducts)
        : slug === "sale"
          ? selectSeasonalArchive(allProducts)
          : allProducts.filter((p) => p.collectionSlugs.includes(slug));

  const eyebrow = col?.eyebrow || (cat ? "Category" : "Collection");
  const title = col?.name || cat?.name || slug;
  const description = col?.description || cat?.description || "";

  return (
    <div className="page-container py-10 md:py-14">
      <div className="mb-8 rounded-3xl bg-sand/65 p-6 sm:p-10">
        <p className="eyebrow eyebrow-tick mb-2">{eyebrow}</p>
        <h1 className="section-heading text-3xl sm:text-4xl lg:text-5xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2.5 max-w-xl text-sm text-ink-muted sm:text-base">
            {description}
          </p>
        )}
      </div>

      <Suspense fallback={<ProductSkeletonGrid />}>
        <CatalogExplorer
          products={scopedProducts}
          categories={categories}
          lockedCategory={cat?.slug}
        />
      </Suspense>
    </div>
  );
}
