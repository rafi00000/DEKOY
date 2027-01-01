import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { fetchBackendRead, getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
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

export function revalidateCatalogCache() {
  revalidateTag(CATALOG_CACHE_TAG, { expire: 0 });
  revalidatePath("/(storefront)", "layout");
}

async function fetchCatalogFromSource(): Promise<CatalogPayload> {
  if (isBackendApiConfigured()) {
    const base = getBackendApiUrl();
    const responses = await Promise.all(
      ["/categories", "/collections", "/products", "/settings"].map(path =>
        fetchBackendRead(`${base}${path}`, { next: { tags: [CATALOG_CACHE_TAG], revalidate: 60 } })
      )
    );
    if (responses.some(response => !response.ok)) throw new Error("Storefront catalog unavailable.");
    const [categories, collections, products, settings] = await Promise.all(responses.map(response => response.json()));
    if (![categories, collections, products].every(Array.isArray) || !settings || typeof settings !== "object") {
      throw new Error("Invalid storefront catalog response.");
    }
    return { categories, collections, products, settings };
  }

  const { connectToDatabase, isDatabaseConfigured } = await import("@/lib/mongodb");
  if (!isDatabaseConfigured()) throw new Error("Storefront catalog is not configured.");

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
    seo: p.seo,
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
    seo: c.seo,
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
    seo: col.seo,
  }));

  const settings: SiteSettingsDTO = rawSettings
    ? { ...rawSettings, supportEnabled: rawSettings.supportEnabled ?? true }
    : { announcementEnabled: false, announcementText: "", supportPhone: "", supportEmail: "", facebookUrl: "", supportEnabled: false };

  return { categories, collections, products, settings };
}

const getNextCachedCatalog = unstable_cache(
  fetchCatalogFromSource,
  ["dekoy-public-catalog-v2"],
  { tags: [CATALOG_CACHE_TAG], revalidate: 60 }
);

const getCachedCatalog = cache(getNextCachedCatalog);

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
