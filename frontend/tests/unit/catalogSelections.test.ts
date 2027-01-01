import { describe, expect, it } from "vitest";
import {
  selectBestSellers,
  selectNewArrivals,
  selectSeasonalArchive,
} from "@/lib/catalogSelections";
import type { ProductDTO } from "@/types/storefront";

function makeProduct(overrides: Partial<ProductDTO>): ProductDTO {
  return {
    id: "p-1",
    name: "Sample Garment",
    slug: "sample-garment",
    description: "Description",
    priceMinor: 185000,
    compareAtPriceMinor: null,
    status: "active",
    images: [],
    categorySlug: "shirts",
    categoryName: "Shirts",
    collectionSlugs: [],
    variants: [],
    isNewArrival: false,
    isBestSeller: false,
    isFeatured: false,
    qualifyingUnitsSold: 0,
    createdAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Dynamic Storefront Catalog Selections", () => {
  it("never fabricates Best Sellers when no qualifying delivered sales exist", () => {
    const products = [
      makeProduct({ id: "p1", isBestSeller: true, qualifyingUnitsSold: 0 }),
      makeProduct({ id: "p2", isFeatured: true, qualifyingUnitsSold: 0 }),
    ];
    expect(selectBestSellers(products)).toEqual([]);
  });

  it("ranks Best Sellers strictly by qualifying delivered sales quantities", () => {
    const products = [
      makeProduct({ id: "p1", name: "Low", qualifyingUnitsSold: 2 }),
      makeProduct({ id: "p2", name: "Top", qualifyingUnitsSold: 9 }),
      makeProduct({ id: "p3", name: "Zero", qualifyingUnitsSold: 0, isBestSeller: true }),
      makeProduct({ id: "p4", name: "Draft", status: "draft", qualifyingUnitsSold: 50 }),
    ];
    const ranked = selectBestSellers(products);
    expect(ranked.map((p) => p.id)).toEqual(["p2", "p1"]);
  });

  it("selects New Arrivals from active flagged or recently published products newest-first", () => {
    const now = new Date("2027-01-01T12:00:00.000Z");
    const products = [
      makeProduct({ id: "old-unflagged", createdAt: "2026-09-01T00:00:00.000Z", isNewArrival: false }),
      makeProduct({ id: "recent-auto", createdAt: "2026-12-25T00:00:00.000Z", isNewArrival: false }),
      makeProduct({ id: "flagged-older", createdAt: "2026-11-01T00:00:00.000Z", isNewArrival: true }),
      makeProduct({ id: "draft-recent", status: "draft", createdAt: "2026-12-31T00:00:00.000Z", isNewArrival: true }),
    ];
    const picked = selectNewArrivals(products, { now, selectionDays: 30 });
    expect(picked.map((p) => p.id)).toEqual(["recent-auto", "flagged-older"]);
  });

  it("selects Seasonal Archive strictly from active valid discounts ordered by discount %", () => {
    const products = [
      makeProduct({ id: "full-price", priceMinor: 185000, compareAtPriceMinor: null }),
      makeProduct({ id: "invalid-compare", priceMinor: 185000, compareAtPriceMinor: 150000 }),
      makeProduct({ id: "ten-pct", priceMinor: 180000, compareAtPriceMinor: 200000 }),
      makeProduct({ id: "thirty-pct", priceMinor: 140000, compareAtPriceMinor: 200000 }),
    ];
    const sale = selectSeasonalArchive(products);
    expect(sale.map((p) => p.id)).toEqual(["thirty-pct", "ten-pct"]);
  });
});
