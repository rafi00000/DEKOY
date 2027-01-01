import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site";
import { getCategories, getCollections, getProducts } from "@/services/catalogService";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = [
    "",
    "/shop",
    "/collections",
    "/about",
    "/contact",
    "/faq",
    "/shipping-returns",
    "/privacy",
    "/terms",
  ].map((path) => ({
    url: `${SITE_CONFIG.url}${path}`,
    lastModified: new Date(),
  }));

  try {
    const [products, categories, collections] = await Promise.all([
      getProducts(),
      getCategories(),
      getCollections(),
    ]);

    const categoryRoutes = categories.map((c) => ({
      url: `${SITE_CONFIG.url}/collections/${c.slug}`,
      lastModified: new Date(),
    }));

    const collectionRoutes = collections.map((c) => ({
      url: `${SITE_CONFIG.url}/collections/${c.slug}`,
      lastModified: new Date(),
    }));

    const productRoutes = products.map((p) => ({
      url: `${SITE_CONFIG.url}/products/${p.slug}`,
      lastModified: new Date(),
    }));

    return [
      ...staticRoutes,
      ...categoryRoutes,
      ...collectionRoutes,
      ...productRoutes,
    ];
  } catch {
    return staticRoutes;
  }
}
