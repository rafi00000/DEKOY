import type { ProductDTO } from "@/types/storefront";

/**
 * Deterministic "You May Also Like" recommendation ranker.
 * Priority:
 *  1. Manual relatedProductIds (preserving admin order)
 *  2. Same collection
 *  3. Same category
 *  4. Overlapping tags & similar price (±25%)
 *  5. Other active in-stock products as fallback
 */
export function getRecommendedProducts(
  currentProduct: ProductDTO,
  allProducts: ProductDTO[],
  limit = 8
): ProductDTO[] {
  const isEligible = (p: ProductDTO) => {
    if (p.id === currentProduct.id || p.slug === currentProduct.slug) return false;
    if (p.status !== "active") return false;
    const totalStock = p.variants.reduce((sum, v) => sum + Math.max(0, v.stock || 0), 0);
    return totalStock > 0;
  };

  const eligible = allProducts.filter(isEligible);
  const byId = new Map(eligible.map((p) => [p.id, p]));
  const picked: ProductDTO[] = [];
  const seen = new Set<string>();

  const pushUnique = (p: ProductDTO) => {
    if (seen.has(p.id) || picked.length >= limit) return;
    seen.add(p.id);
    picked.push(p);
  };

  // 1. Manual related products
  for (const rid of currentProduct.relatedProductIds ?? []) {
    const match = byId.get(rid);
    if (match) pushUnique(match);
  }

  const currentCols = new Set(currentProduct.collectionSlugs ?? []);
  const currentTags = new Set((currentProduct.tags ?? []).map((t) => t.toLowerCase()));
  const basePrice = currentProduct.priceMinor || 0;

  // 2–5. Scored ranking
  const scored = eligible
    .filter((p) => !seen.has(p.id))
    .map((p) => {
      let score = 0;
      const sharedCols = (p.collectionSlugs ?? []).filter((c) => currentCols.has(c)).length;
      if (sharedCols > 0) score += 300 + sharedCols * 20;

      if (p.categorySlug === currentProduct.categorySlug) score += 200;

      const sharedTags = (p.tags ?? []).filter((t) =>
        currentTags.has(t.toLowerCase())
      ).length;
      if (sharedTags > 0) score += 100 + sharedTags * 15;

      if (basePrice > 0 && p.priceMinor > 0) {
        const diffRatio = Math.abs(p.priceMinor - basePrice) / basePrice;
        if (diffRatio <= 0.25) score += 60;
        else if (diffRatio <= 0.45) score += 25;
      }

      if (p.isBestSeller) score += 10;
      if (p.isFeatured) score += 8;
      if (p.isNewArrival) score += 5;

      return { product: p, score };
    })
    .sort((a, b) => b.score - a.score);

  for (const entry of scored) {
    pushUnique(entry.product);
    if (picked.length >= limit) break;
  }

  return picked;
}
