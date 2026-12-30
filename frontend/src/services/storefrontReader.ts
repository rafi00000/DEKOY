import {
  FALLBACK_CATEGORIES,
  FALLBACK_COLLECTIONS,
  FALLBACK_HERO_SETTINGS,
  FALLBACK_HERO_SLIDES,
  FALLBACK_PRODUCTS,
  FALLBACK_SITE_SETTINGS,
} from "@/data/fallbackCatalog";
import type {
  CategoryDTO,
  CollectionDTO,
  HeroSettingsDTO,
  HeroSlideDTO,
  ProductDTO,
  SiteSettingsDTO,
} from "@/types/storefront";

export function getPublicHeroFallback(): {
  slides: HeroSlideDTO[];
  settings: HeroSettingsDTO;
} {
  return {
    slides: FALLBACK_HERO_SLIDES,
    settings: FALLBACK_HERO_SETTINGS,
  };
}

export function getFallbackCategories(): CategoryDTO[] {
  return FALLBACK_CATEGORIES.map((cat) => ({
    ...cat,
    productCount: FALLBACK_PRODUCTS.filter((p) => p.categorySlug === cat.slug).length,
  }));
}

export function getFallbackCollections(): CollectionDTO[] {
  return FALLBACK_COLLECTIONS;
}

export function getFallbackProducts(): ProductDTO[] {
  return FALLBACK_PRODUCTS;
}

export function getFallbackSiteSettings(): SiteSettingsDTO {
  return FALLBACK_SITE_SETTINGS;
}
