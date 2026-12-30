"use client";

import Link from "next/link";
import Image from "next/image";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { discountPercent, formatMoney } from "@/lib/money";
import { useWishlistStore } from "@/stores/useWishlistStore";
import { cn } from "@/lib/utils";
import type { ProductDTO } from "@/types/storefront";

export function ProductCard({
  product,
  priority = false,
}: {
  product: ProductDTO;
  priority?: boolean;
}) {
  const saved = useWishlistStore((s) => s.productIds.includes(product.id));
  const toggle = useWishlistStore((s) => s.toggle);

  const primaryImage = product.images[0];
  const secondaryImage = product.images[1];
  const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);
  const inStock = totalStock > 0;
  const discount = discountPercent(product.priceMinor, product.compareAtPriceMinor);

  // Deduplicate distinct colors for swatch dots
  const uniqueColors = Array.from(
    new Map(
      product.variants.map((v) => [v.color, { color: v.color, hex: v.colorHex }])
    ).values()
  );

  const handleSave = () => {
    const nowSaved = toggle(product.id);
    toast.success(
      nowSaved
        ? `Saved ${product.name} to wishlist`
        : `Removed ${product.name} from wishlist`
    );
  };

  return (
    <article className="group relative flex flex-col">
      <Link href={`/products/${product.slug}`} className="block">
        <div className="relative aspect-[3/4] overflow-hidden rounded-[14px] bg-subtle">
          {primaryImage ? (
            <>
              <Image
                src={primaryImage.publicId}
                alt={primaryImage.alt || product.name}
                fill
                priority={priority}
                sizes="(min-width: 1024px) 24vw, (min-width: 640px) 32vw, 48vw"
                className={cn(
                  "object-cover transition-all duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]",
                  secondaryImage && "group-hover:opacity-0"
                )}
              />
              {secondaryImage && (
                <Image
                  src={secondaryImage.publicId}
                  alt={secondaryImage.alt || product.name}
                  fill
                  sizes="(min-width: 1024px) 24vw, (min-width: 640px) 32vw, 48vw"
                  className="object-cover opacity-0 transition-all duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-ink-muted">
              DEKOY
            </div>
          )}

          {/* Top-left stacked badges: max-w keeps clear of top-right wishlist button at 320px */}
          {(product.badge || discount > 0) && (
            <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex max-w-[calc(100%-3.5rem)] flex-col items-start gap-1">
              {discount > 0 && (
                <span className="rounded-full bg-bottle px-2.5 py-1 text-[11px] font-semibold leading-none text-white">
                  −{discount}%
                </span>
              )}
              {product.badge && (
                <span className="rounded-full bg-ivory/95 px-2.5 py-1 text-[11px] font-semibold leading-none text-charcoal shadow-[var(--shadow-subtle)]">
                  {product.badge}
                </span>
              )}
            </div>
          )}

          {!inStock && (
            <div className="absolute inset-0 z-10 flex items-end justify-center bg-forest/35 p-3">
              <span className="rounded-full bg-ivory px-3.5 py-1.5 text-2xs font-semibold text-charcoal">
                Sold Out
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-col gap-1 px-0.5">
          <h3 className="line-clamp-2 min-h-[2.5em] text-sm font-semibold leading-snug text-charcoal sm:text-[0.9375rem]">
            {product.name}
          </h3>

          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs text-ink-muted">{product.categoryName}</p>
            {uniqueColors.length > 0 && (
              <div className="flex items-center gap-1" aria-label="Available colors">
                {uniqueColors.slice(0, 4).map((c) => (
                  <span
                    key={c.color}
                    title={c.color}
                    className="size-2.5 rounded-full border border-line-strong"
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            )}
          </div>

          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm sm:text-[0.9375rem]">
            <span
              className={cn(
                "font-semibold",
                discount > 0 ? "text-bottle" : "text-charcoal"
              )}
            >
              {formatMoney(product.priceMinor)}
            </span>
            {discount > 0 && product.compareAtPriceMinor && (
              <span className="text-xs text-ink-muted line-through">
                {formatMoney(product.compareAtPriceMinor)}
              </span>
            )}
          </p>
        </div>
      </Link>

      <button
        type="button"
        onClick={handleSave}
        aria-label={saved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
        aria-pressed={saved}
        className="absolute top-2.5 right-2.5 z-20 flex size-9 items-center justify-center rounded-full bg-ivory/90 text-charcoal shadow-[var(--shadow-subtle)] transition-transform duration-[180ms] hover:scale-105 active:scale-95"
      >
        <Heart
          strokeWidth={1.75}
          className={cn("size-4 transition-colors", saved && "fill-bottle text-bottle")}
        />
      </button>
    </article>
  );
}
