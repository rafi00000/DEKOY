import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import {
  FALLBACK_CATEGORIES,
  FALLBACK_COLLECTIONS,
  FALLBACK_PRODUCTS,
  FALLBACK_SITE_SETTINGS,
} from "@/data/fallbackCatalog";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import type {
  CategoryDTO,
  CollectionDTO,
  ProductDTO,
  SiteSettingsDTO,
} from "@/types/storefront";

export const CATALOG_CACHE_TAG = "catalog";

interface CatalogPayload {
  categories: CategoryDTO[];
  collections: CollectionDTO[];
  products: ProductDTO[];
  settings: SiteSettingsDTO;
}

const MEM_TTL_MS = 30_000;
let memCatalog: { data: CatalogPayload; expiresAt: number } | null = null;
let inflightCatalog: Promise<CatalogPayload> | null = null;

export function revalidateCatalogCache() {
  memCatalog = null;
  inflightCatalog = null;
  revalidateTag(CATALOG_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/collections");
  revalidatePath("/checkout");
}

async function fetchCatalogFromSource(): Promise<CatalogPayload> {
  if (isBackendApiConfigured()) {
    try {
      const base = getBackendApiUrl();
      const [catRes, colRes, prodRes, setRes] = await Promise.all([
        fetch(`${base}/categories`, { next: { tags: [CATALOG_CACHE_TAG], revalidate: 60 } }),
        fetch(`${base}/collections`, { next: { tags: [CATALOG_CACHE_TAG], revalidate: 60 } }),
        fetch(`${base}/products`, { next: { tags: [CATALOG_CACHE_TAG], revalidate: 60 } }),
        fetch(`${base}/settings`, { next: { tags: [CATALOG_CACHE_TAG], revalidate: 60 } }),
      ]);

      if (catRes.ok && colRes.ok && prodRes.ok) {
        const [rawCats, rawCols, rawProds, rawSettings] = await Promise.all([
          catRes.json() as Promise<CategoryDTO[]>,
          colRes.json() as Promise<CollectionDTO[]>,
          prodRes.json() as Promise<ProductDTO[]>,
          setRes.ok
            ? (setRes.json() as Promise<SiteSettingsDTO>)
            : Promise.resolve(FALLBACK_SITE_SETTINGS),
        ]);

        // Live backend responded cleanly: return actual MongoDB state (including empty store after reset)
        return {
          categories: rawCats.map((c) => ({
            ...c,
            productCount: rawProds.filter((p) => p.categorySlug === c.slug).length,
          })),
          collections: rawCols,
          products: rawProds,
          settings: { ...FALLBACK_SITE_SETTINGS, ...rawSettings },
        };
      }
    } catch {
      // Backend unreachable locally -> fall back cleanly
    }
  }

  // Lazy-load Mongoose only when running without the separate Express backend
  const { connectToDatabase, isDatabaseConfigured } = await import("@/lib/mongodb");
  if (!isDatabaseConfigured()) {
    return {
      categories: FALLBACK_CATEGORIES,
      collections: FALLBACK_COLLECTIONS,
      products: FALLBACK_PRODUCTS,
      settings: FALLBACK_SITE_SETTINGS,
    };
  }

  const [{ CategoryModel }, { CollectionModel }, { ProductModel }, { SiteSettingsModel }] =
    await Promise.all([
      import("@/models/Category"),
      import("@/models/Collection"),
      import("@/models/Product"),
      import("@/models/SiteSettings"),
    ]);

  await connectToDatabase();
  const [rawCats, rawCols, rawProds, rawSettings] = await Promise.all([
    CategoryModel.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
    CollectionModel.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
    ProductModel.find({ status: "active" }).sort({ sortOrder: 1, createdAt: -1 }).lean(),
    SiteSettingsModel.findOne({ key: "default" }).lean(),
  ]);

  if (rawProds.length === 0 && rawCats.length === 0) {
    return {
      categories: FALLBACK_CATEGORIES,
      collections: FALLBACK_COLLECTIONS,
      products: FALLBACK_PRODUCTS,
      settings: FALLBACK_SITE_SETTINGS,
    };
  }

  const products: ProductDTO[] = rawProds.map((p) => ({
    id: String(p._id),
    name: p.name,
    slug: p.slug,
    shortDescription: p.shortDescription ?? "",
    description: p.description,
    fabricAndCare: p.fabricAndCare ?? undefined,
    priceMinor: p.priceMinor,
    compareAtPriceMinor: p.compareAtPriceMinor ?? null,
    status: p.status,
    badge: p.badge ?? null,
    images: p.images ?? [],
    categorySlug: p.categorySlug,
    categoryName: p.categoryName,
    collectionSlugs: p.collectionSlugs ?? [],
    variants: p.variants ?? [],
    sizeGuideKey: p.sizeGuideKey ?? "tops",
    isNewArrival: Boolean(p.isNewArrival),
    isBestSeller: Boolean(p.isBestSeller),
    isFeatured: Boolean(p.isFeatured),
  }));

  const categories: CategoryDTO[] = rawCats.map((c) => ({
    id: String(c._id),
    name: c.name,
    slug: c.slug,
    description: c.description ?? "",
    image: c.image ?? "",
    imageAlt: c.imageAlt ?? c.name,
    sortOrder: c.sortOrder ?? 0,
    productCount: products.filter((p) => p.categorySlug === c.slug).length,
  }));

  const collections: CollectionDTO[] = rawCols.map((col) => ({
    id: String(col._id),
    name: col.name,
    slug: col.slug,
    eyebrow: col.eyebrow ?? "",
    subtitle: col.subtitle ?? "",
    description: col.description ?? "",
    type: col.type ?? "curated",
    coverImage: col.coverImage ?? "",
    desktopBannerImage: col.desktopBannerImage ?? "",
    mobileBannerImage: col.mobileBannerImage ?? "",
    isFeatured: Boolean(col.isFeatured),
  }));

  const settings: SiteSettingsDTO = rawSettings
    ? {
        announcementEnabled: Boolean(rawSettings.announcementEnabled),
        announcementText: rawSettings.announcementText ?? "",
        announcementUrl: rawSettings.announcementUrl ?? "",
        supportPhone:
          rawSettings.supportPhone || FALLBACK_SITE_SETTINGS.supportPhone,
        supportEmail:
          rawSettings.supportEmail || FALLBACK_SITE_SETTINGS.supportEmail,
        facebookUrl:
          rawSettings.facebookUrl || FALLBACK_SITE_SETTINGS.facebookUrl,
        supportEnabled: rawSettings.supportEnabled ?? true,
      }
    : FALLBACK_SITE_SETTINGS;

  return { categories, collections, products, settings };
}

const getNextCachedCatalog = unstable_cache(
  fetchCatalogFromSource,
  ["dekoy-public-catalog"],
  { tags: [CATALOG_CACHE_TAG], revalidate: 60 }
);

async function getCachedCatalog(): Promise<CatalogPayload> {
  const now = Date.now();
  if (memCatalog && memCatalog.expiresAt > now) {
    return memCatalog.data;
  }
  if (!inflightCatalog) {
    inflightCatalog = getNextCachedCatalog()
      .then((data) => {
        memCatalog = { data, expiresAt: Date.now() + MEM_TTL_MS };
        return data;
      })
      .finally(() => {
        inflightCatalog = null;
      });
  }
  return inflightCatalog;
}

export async function getCategories(): Promise<CategoryDTO[]> {
  const { categories, products } = await getCachedCatalog();
  return categories.map((cat) => ({
    ...cat,
    productCount:
      cat.productCount ??
      products.filter((p) => p.categorySlug === cat.slug).length,
  }));
}

export async function getCollections(): Promise<CollectionDTO[]> {
  const { collections } = await getCachedCatalog();
  return collections;
}

export async function getProducts(): Promise<ProductDTO[]> {
  const { products } = await getCachedCatalog();
  return products;
}

export async function getProductBySlug(slug: string): Promise<ProductDTO | null> {
  const products = await getProducts();
  return products.find((p) => p.slug === slug) ?? null;
}

export async function getSiteSettings(): Promise<SiteSettingsDTO> {
  const { settings } = await getCachedCatalog();
  return settings;
}
