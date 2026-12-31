"use client";

import { useEffect, useState } from "react";
import { Heart, Loader2 } from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
import { Button } from "@/components/ui/button";
import { useWishlistStore } from "@/stores/useWishlistStore";
import type { ProductDTO } from "@/types/storefront";

export default function AccountWishlistPage() {
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [unavailableCount, setUnavailableCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const savedIds = useWishlistStore((s) => s.productIds);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/customer/wishlist", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { products: [], productIds: [], unavailableCount: 0 }))
      .then((data) => {
        if (cancelled) return;
        setProducts(data.products || []);
        setUnavailableCount(data.unavailableCount || 0);
        if (Array.isArray(data.productIds)) {
          useWishlistStore.setState({ productIds: data.productIds });
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleProducts = products.filter((p) => savedIds.includes(p.id));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-surface p-6">
        <p className="eyebrow eyebrow-tick mb-1">Saved Pieces</p>
        <h1 className="section-heading text-2xl">Wishlist ({visibleProducts.length})</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Saved to your DEKOY account across devices. Click any piece to choose your size and add to
          bag.
        </p>
        {unavailableCount > 0 && (
          <p className="mt-2 text-xs text-amber-700">
            {unavailableCount} previously saved item(s) are no longer available in the catalog.
          </p>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-line bg-surface p-14 text-sm text-ink-muted">
          <Loader2 className="mr-2 size-4 animate-spin text-bottle" />
          Loading wishlist...
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-12 text-center">
          <Heart className="mx-auto size-7 text-bottle" />
          <p className="mt-3 text-sm font-semibold text-charcoal">Your wishlist is empty</p>
          <p className="mt-1 text-xs text-ink-muted">
            Tap the heart icon on any DEKOY piece to save it here for later.
          </p>
          <Button href="/shop" variant="brand" size="pill-sm" className="mt-4">
            Browse Collection
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
