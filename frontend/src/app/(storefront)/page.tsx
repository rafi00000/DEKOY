import type { ReactNode } from "react";
import { HeroCarousel } from "@/components/hero/HeroCarousel";
import { CategoryRail } from "@/components/storefront/CategoryRail";
import { ProductRail } from "@/components/storefront/ProductRail";
import { FeaturedEditorial } from "@/components/storefront/FeaturedEditorial";
import { BrandStory } from "@/components/storefront/BrandStory";
import { TrustStrip } from "@/components/storefront/TrustStrip";
import { Reveal } from "@/components/ui/Reveal";
import {
  selectBestSellers,
  selectNewArrivals,
  selectSeasonalArchive,
} from "@/lib/catalogSelections";
import {
  getCategories,
  getCollections,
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
  const [{ slides, settings: heroSettings }, categories, products, siteSettings, collections] =
    await Promise.all([
      getPublishedHeroData(),
      getCategories(),
      getProducts(),
      getSiteSettings(),
      getCollections(),
    ]);

  const newArrivals = selectNewArrivals(products, { limit: 8 });
  const bestSellers = selectBestSellers(products, { limit: 8 });
  const saleItems = selectSeasonalArchive(products, { limit: 8 });

  const editorialSlug = siteSettings.storefrontContent?.editorialCollectionSlug;
  const editorial = editorialSlug
    ? collections.find((collection) => collection.slug === editorialSlug)
    : collections.find((collection) => collection.type === "curated" && collection.isFeatured);
  const configured = siteSettings.homepageSections;
  const sectionLabel = (key: string, defaultLabel: string) =>
    configured?.find((section) => section.key === key)?.label?.trim() || defaultLabel;

  const storeName = siteSettings.storeName?.trim() || "DEKOY";
  const location =
    siteSettings.storefrontContent?.location?.trim() ||
    siteSettings.invoiceConfig?.address?.trim() ||
    "";

  const showHero =
    heroSettings.isEnabled &&
    (slides.length > 0 || Boolean(heroSettings.fallbackHeading?.trim()));

  const sectionRenderers: Record<string, ReactNode> = {
    hero: showHero ? (
      <HeroCarousel
        key="hero"
        slides={slides}
        settings={heroSettings}
        storeName={storeName}
        location={location}
      />
    ) : null,
    categories: categories.length > 0 ? (
      <Reveal key="categories">
        <CategoryRail
          title={sectionLabel("categories", "Shop by Category")}
          categories={categories}
        />
      </Reveal>
    ) : null,
    new_arrivals: newArrivals.length > 0 ? (
      <Reveal key="new_arrivals">
        <ProductRail
          id="new-arrivals"
          eyebrow="Just Landed"
          title={sectionLabel("new_arrivals", "New Arrivals")}
          href="/collections/new-arrivals"
          products={newArrivals}
        />
      </Reveal>
    ) : null,
    editorial: editorial ? (
      <Reveal key="editorial">
        <FeaturedEditorial collection={editorial} products={products} />
      </Reveal>
    ) : null,
    best_sellers: bestSellers.length > 0 ? (
      <Reveal key="best_sellers">
        <ProductRail
          id="best-sellers"
          eyebrow="Most Loved"
          title={sectionLabel("best_sellers", "Best Sellers")}
          href="/collections/best-sellers"
          products={bestSellers}
        />
      </Reveal>
    ) : null,
    seasonal_archive: saleItems.length > 0 ? (
      <Reveal key="seasonal_archive">
        <ProductRail
          id="seasonal-drop"
          eyebrow="Selected Markdowns"
          title={sectionLabel("seasonal_archive", "Seasonal Archive")}
          href="/collections/sale"
          products={saleItems}
        />
      </Reveal>
    ) : null,
    brand_story: (
      <Reveal key="brand_story">
        <BrandStory
          content={siteSettings.storefrontContent?.pages?.about}
          image={siteSettings.storefrontContent?.brandStoryImage}
          storeName={storeName}
        />
      </Reveal>
    ),
    trust_strip: (
      <Reveal key="trust_strip">
        <TrustStrip settings={siteSettings} />
      </Reveal>
    ),
  };

  const orderedKeys =
    configured !== undefined
      ? [...configured]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .filter((s) => s.visible !== false)
          .map((s) => s.key)
      : DEFAULT_ORDER;

  return <>{orderedKeys.map((key) => sectionRenderers[key] ?? null)}</>;
}
