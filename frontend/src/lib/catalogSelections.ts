import type { ProductDTO } from "@/types/storefront";

const NEW_ARRIVAL_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

function createdTimeMs(p: ProductDTO): number {
  if (!p.createdAt) return 0;
  const t = new Date(p.createdAt).getTime();
  return Number.isFinite(t) ? t : 0;
}

/**
 * Selects real published New Arrivals using explicit product flags or recent
 * publication date (within selectionDays), ordered newest-first.
 */
export function selectNewArrivals(
  products: ProductDTO[],
  options: { limit?: number; selectionDays?: number; now?: Date } = {}
): ProductDTO[] {
  const { limit, selectionDays = 30, now = new Date() } = options;
  const cutoffMs = now.getTime() - Math.max(1, selectionDays) * 24 * 60 * 60 * 1000;

  const eligible = products
    .filter((p) => {
      if (p.status !== "active") return false;
      if (p.isNewArrival) return true;
      const created = createdTimeMs(p);
      return created > 0 && created >= cutoffMs;
    })
    .sort((a, b) => createdTimeMs(b) - createdTimeMs(a));

  return typeof limit === "number" ? eligible.slice(0, limit) : eligible;
}

/**
 * Selects real Best Sellers strictly from actual qualifying delivered sales
 * quantities (excluding cancelled, returned, pending, failed, and RTO orders).
 * Never fabricates best sellers when no qualifying sales exist.
 */
export function selectBestSellers(
  products: ProductDTO[],
  options: { limit?: number } = {}
): ProductDTO[] {
  const eligible = products
    .filter((p) => p.status === "active" && (p.qualifyingUnitsSold ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.qualifyingUnitsSold ?? 0) - (a.qualifyingUnitsSold ?? 0) ||
        b.priceMinor - a.priceMinor
    );

  return typeof options.limit === "number" ? eligible.slice(0, options.limit) : eligible;
}

/**
 * Selects active products with valid promotional discounts (compareAtPriceMinor > priceMinor > 0),
 * ordered by highest discount percentage first.
 */
export function selectSeasonalArchive(
  products: ProductDTO[],
  options: { limit?: number } = {}
): ProductDTO[] {
  const eligible = products
    .filter(
      (p) =>
        p.status === "active" &&
        p.priceMinor > 0 &&
        typeof p.compareAtPriceMinor === "number" &&
        p.compareAtPriceMinor > p.priceMinor
    )
    .sort((a, b) => {
      const pctA = ((a.compareAtPriceMinor! - a.priceMinor) / a.compareAtPriceMinor!) * 100;
      const pctB = ((b.compareAtPriceMinor! - b.priceMinor) / b.compareAtPriceMinor!) * 100;
      return pctB - pctA;
    });

  return typeof options.limit === "number" ? eligible.slice(0, options.limit) : eligible;
}

export { NEW_ARRIVAL_WINDOW_MS };
