import { Suspense } from "react";
import type { Metadata } from "next";
import { CatalogExplorer } from "@/components/product/CatalogExplorer";
import { ProductSkeletonGrid } from "@/components/product/ProductCardSkeleton";
import { getCategories, getProducts, getSiteSettings } from "@/services/catalogService";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const title = settings.storefrontContent?.shopTitle?.trim() || "Shop All";
  const description =
    settings.storefrontContent?.shopDescription?.trim() ||
    settings.storefrontContent?.siteDescription?.trim() ||
    undefined;
  return { title, description };
}

export default async function ShopPage() {
  const [products, categories, settings] = await Promise.all([
    getProducts(),
    getCategories(),
    getSiteSettings(),
  ]);

  const eyebrow = settings.storefrontContent?.shopEyebrow?.trim() || "Catalog";
  const title = settings.storefrontContent?.shopTitle?.trim() || "Shop All Pieces";
  const description =
    settings.storefrontContent?.shopDescription?.trim() ||
    settings.storefrontContent?.tagline?.trim() ||
    "";

  return (
    <div className="page-container py-10 md:py-14">
      <div className="mb-8 rounded-3xl bg-sage/45 p-6 sm:p-10">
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
        <CatalogExplorer products={products} categories={categories} />
      </Suspense>
    </div>
  );
}
