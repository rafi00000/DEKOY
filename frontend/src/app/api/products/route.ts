import { NextResponse } from "next/server";
import { getProducts } from "@/services/catalogService";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const category = (searchParams.get("category") || "").trim().toLowerCase();
  const collection = (searchParams.get("collection") || "").trim().toLowerCase();
  const limit = Math.min(48, Math.max(1, Number(searchParams.get("limit") || 24)));

  let items = await getProducts();

  if (q) {
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.variants.some((v) => v.color.toLowerCase().includes(q))
    );
  }
  if (category) {
    items = items.filter((p) => p.categorySlug === category);
  }
  if (collection) {
    items = items.filter(
      (p) =>
        p.collectionSlugs.includes(collection) ||
        (collection === "new-arrivals" && p.isNewArrival) ||
        (collection === "best-sellers" && p.isBestSeller) ||
        (collection === "sale" &&
          Boolean(p.compareAtPriceMinor && p.compareAtPriceMinor > p.priceMinor))
    );
  }

  return NextResponse.json(
    { products: items.slice(0, limit), total: items.length },
    { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } }
  );
}
