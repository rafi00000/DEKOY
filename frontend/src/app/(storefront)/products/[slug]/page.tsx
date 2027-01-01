import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailView } from "@/components/product/ProductDetailView";
import { ProductReviews } from "@/components/product/ProductReviews";
import { SITE_CONFIG } from "@/config/site";
import { buildImageUrl } from "@/lib/imageLoader";
import { getRecommendedProducts } from "@/lib/recommendations";
import {
  getProductBySlug,
  getProducts,
  getSiteSettings,
} from "@/services/catalogService";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Product Not Found" };

  const title = product.seo?.title?.trim() || product.name;
  const description =
    product.seo?.description?.trim() ||
    product.shortDescription ||
    product.description.slice(0, 155);
  const image = product.images[0]?.publicId
    ? buildImageUrl(product.images[0].publicId, 1200)
    : undefined;

  return {
    title,
    description,
    alternates: { canonical: `${SITE_CONFIG.url}/products/${product.slug}` },
    openGraph: {
      title,
      description,
      images: image ? [{ url: image }] : undefined,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [product, allProducts, siteSettings] = await Promise.all([
    getProductBySlug(slug),
    getProducts(),
    getSiteSettings(),
  ]);

  if (!product) {
    notFound();
  }

  const related = getRecommendedProducts(product, allProducts, 8);

  const variantPrices = product.variants.map(
    (v) => v.priceOverrideMinor ?? product.priceMinor
  );
  const lowPrice = Math.min(...(variantPrices.length ? variantPrices : [product.priceMinor]));
  const highPrice = Math.max(...(variantPrices.length ? variantPrices : [product.priceMinor]));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images.map((i) => buildImageUrl(i.publicId, 1200)),
    sku: product.variants[0]?.sku,
    category: product.categoryName,
    brand: { "@type": "Brand", name: siteSettings.storeName?.trim() || SITE_CONFIG.name },
    offers:
      product.variants.length > 1
        ? {
            "@type": "AggregateOffer",
            priceCurrency: siteSettings.currencyCode || "BDT",
            lowPrice: (lowPrice / 100).toFixed(2),
            highPrice: (highPrice / 100).toFixed(2),
            offerCount: product.variants.length,
            offers: product.variants.map((v) => ({
              "@type": "Offer",
              sku: v.sku,
              priceCurrency: siteSettings.currencyCode || "BDT",
              price: ((v.priceOverrideMinor ?? product.priceMinor) / 100).toFixed(2),
              availability:
                v.stock > 0
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
              url: `${SITE_CONFIG.url}/products/${product.slug}`,
            })),
          }
        : {
            "@type": "Offer",
            priceCurrency: siteSettings.currencyCode || "BDT",
            price: (product.priceMinor / 100).toFixed(2),
            availability: product.variants.some((v) => v.stock > 0)
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
            url: `${SITE_CONFIG.url}/products/${product.slug}`,
          },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <ProductDetailView
        product={product}
        relatedProducts={related}
        catalogProducts={allProducts}
        siteSettings={siteSettings}
      />
      <ProductReviews key={product.id} productId={product.id} />
    </>
  );
}
