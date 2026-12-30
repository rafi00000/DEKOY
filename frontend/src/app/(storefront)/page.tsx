import type { ReactNode } from "react";
import { HeroCarousel } from "@/components/hero/HeroCarousel";
import { CategoryRail } from "@/components/storefront/CategoryRail";
import { ProductRail } from "@/components/storefront/ProductRail";
import { FeaturedEditorial } from "@/components/storefront/FeaturedEditorial";
import { BrandStory } from "@/components/storefront/BrandStory";
import { TrustStrip } from "@/components/storefront/TrustStrip";
import { Reveal } from "@/components/ui/Reveal";
import {
  getCategories,
  getProducts,
  getSiteSettings,
} from "@/services/catalogService";
import { getPublishedHeroData } from "@/services/heroService";

const DEFAULT_ORDER = [
  "hero",
  "categories",
  "new_arrivals",
  "editorial",
  "best_sellers",
  "seasonal_archive",
  "brand_story",
  "trust_strip",
];

export default async function HomePage() {
  const [{ slides, settings: heroSettings }, categories, products, siteSettings] =
    await Promise.all([
      getPublishedHeroData(),
      getCategories(),
      getProducts(),
      getSiteSettings(),
    ]);

  const newArrivals = products.filter((p) => p.isNewArrival);
  const bestSellers = products.filter((p) => p.isBestSeller);
  const saleItems = products.filter(
    (p) => p.compareAtPriceMinor && p.compareAtPriceMinor > p.priceMinor
  );

  const sectionRenderers: Record<string, ReactNode> = {
    hero: <HeroCarousel key="hero" slides={slides} settings={heroSettings} />,
    categories: (
      <Reveal key="categories">
        <CategoryRail categories={categories} />
      </Reveal>
    ),
    new_arrivals: (
      <Reveal key="new_arrivals">
        <ProductRail
          id="new-arrivals"
          eyebrow="Just Landed"
          title="New Arrivals"
          href="/collections/new-arrivals"
          products={newArrivals}
        />
      </Reveal>
    ),
    editorial: (
      <Reveal key="editorial">
        <FeaturedEditorial />
      </Reveal>
    ),
    best_sellers: (
      <Reveal key="best_sellers">
        <ProductRail
          id="best-sellers"
          eyebrow="Most Loved"
          title="Best Sellers"
          href="/collections/best-sellers"
          products={bestSellers}
        />
      </Reveal>
    ),
    seasonal_archive:
      saleItems.length > 0 ? (
        <Reveal key="seasonal_archive">
          <ProductRail
            id="seasonal-drop"
            eyebrow="Selected Markdowns"
            title="Seasonal Archive"
            href="/collections/sale"
            products={saleItems}
          />
        </Reveal>
      ) : null,
    brand_story: (
      <Reveal key="brand_story">
        <BrandStory />
      </Reveal>
    ),
    trust_strip: (
      <Reveal key="trust_strip">
        <TrustStrip />
      </Reveal>
    ),
  };

  const configured = siteSettings.homepageSections;
  const orderedKeys =
    configured && configured.length > 0
      ? [...configured]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .filter((s) => s.visible !== false)
          .map((s) => s.key)
      : DEFAULT_ORDER;

  return <>{orderedKeys.map((key) => sectionRenderers[key] ?? null)}</>;
}
