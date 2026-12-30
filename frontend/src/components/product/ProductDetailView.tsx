"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ProductRail } from "@/components/storefront/ProductRail";
import { SizeGuideDialog } from "@/components/product/SizeGuideDialog";
import { discountPercent, formatMoney } from "@/lib/money";
import { useCartStore } from "@/stores/useCartStore";
import { useUiStore } from "@/stores/useUiStore";
import { useWishlistStore } from "@/stores/useWishlistStore";
import { cn } from "@/lib/utils";
import type { ProductDTO } from "@/types/storefront";

export function ProductDetailView({
  product,
  relatedProducts,
}: {
  product: ProductDTO;
  relatedProducts: ProductDTO[];
}) {
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useUiStore((s) => s.openCart);
  const saved = useWishlistStore((s) => s.productIds.includes(product.id));
  const toggleWishlist = useWishlistStore((s) => s.toggle);

  const colors = useMemo(() => {
    const map = new Map<string, string>();
    product.variants.forEach((v) => map.set(v.color, v.colorHex));
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [product.variants]);

  const sizes = useMemo(() => {
    const set = new Set<string>();
    product.variants.forEach((v) => set.add(v.size));
    return Array.from(set);
  }, [product.variants]);

  // Default to first in-stock color
  const firstInStock = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [selectedColor, setSelectedColor] = useState(firstInStock?.color ?? "");
  const [selectedSize, setSelectedSize] = useState(firstInStock?.size ?? "");
  const [qty, setQty] = useState(1);
  const [imgIndex, setImgIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);

  const primaryCtaRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const el = primaryCtaRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBar(!entry.isIntersecting),
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const activeVariant = useMemo(
    () =>
      product.variants.find(
        (v) => v.color === selectedColor && v.size === selectedSize
      ) ?? null,
    [product.variants, selectedColor, selectedSize]
  );

  const activePriceMinor = activeVariant?.priceOverrideMinor ?? product.priceMinor;
  const discount = discountPercent(activePriceMinor, product.compareAtPriceMinor);
  const maxStock = activeVariant?.stock ?? 0;
  const canAdd = Boolean(activeVariant && maxStock > 0);
  const images = product.images;
  const currentImage = images[imgIndex] ?? images[0];

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    const match =
      product.variants.find((v) => v.color === color && v.size === selectedSize && v.stock > 0) ??
      product.variants.find((v) => v.color === color && v.stock > 0) ??
      product.variants.find((v) => v.color === color);
    if (match) setSelectedSize(match.size);
    setQty(1);
  };

  const handleAddToBag = () => {
    if (!activeVariant || activeVariant.stock <= 0) {
      toast.error("This size and color combination is currently sold out.");
      return;
    }
    addItem({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      categoryName: product.categoryName,
      sku: activeVariant.sku,
      size: activeVariant.size,
      color: activeVariant.color,
      colorHex: activeVariant.colorHex,
      image: activeVariant.image || images[0]?.publicId,
      unitPriceMinor: activePriceMinor,
      quantity: Math.min(qty, activeVariant.stock),
      maxStock: activeVariant.stock,
    });
    openCart();
  };

  return (
    <>
      <div className="page-container pt-6 pb-12 md:pt-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <Link href="/" className="hover:text-bottle">Home</Link>
          <span>/</span>
          <Link href={`/collections/${product.categorySlug}`} className="hover:text-bottle">
            {product.categoryName}
          </Link>
          <span>/</span>
          <span className="font-medium text-charcoal">{product.name}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left: Gallery */}
          <div className="lg:col-span-7">
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              {images.length > 1 && (
                <div className="flex gap-2.5 overflow-x-auto sm:w-20 sm:flex-col">
                  {images.map((img, i) => (
                    <button
                      key={`${img.publicId}-${i}`}
                      type="button"
                      onClick={() => setImgIndex(i)}
                      aria-label={`View image ${i + 1}`}
                      className={cn(
                        "relative aspect-[3/4] w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-subtle sm:w-full",
                        i === imgIndex ? "border-bottle" : "border-transparent opacity-70 hover:opacity-100"
                      )}
                    >
                      <Image
                        src={img.publicId}
                        alt={img.alt || product.name}
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <div
                onTouchStart={(e) => {
                  touchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (images.length <= 1 || touchStartX.current === null) return;
                  const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                  if (Math.abs(dx) > 40) {
                    setImgIndex((i) =>
                      dx < 0 ? (i + 1) % images.length : (i - 1 + images.length) % images.length
                    );
                  }
                  touchStartX.current = null;
                }}
                className="relative aspect-[3/4] flex-1 overflow-hidden rounded-2xl bg-subtle"
              >
                {currentImage && (
                  <Image
                    src={currentImage.publicId}
                    alt={currentImage.alt || product.name}
                    fill
                    priority
                    sizes="(min-width: 1024px) 52vw, 100vw"
                    className="object-cover"
                  />
                )}

                <div className="absolute top-3 left-3 flex flex-col items-start gap-1.5">
                  {discount > 0 && <Badge variant="default">−{discount}%</Badge>}
                  {product.badge && <Badge variant="ivory">{product.badge}</Badge>}
                </div>

                <button
                  type="button"
                  aria-label="Zoom image"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-ivory/90 text-charcoal shadow-[var(--shadow-subtle)] hover:bg-white"
                >
                  <Expand className="size-4" />
                </button>

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() =>
                        setImgIndex((i) => (i - 1 + images.length) % images.length)
                      }
                      className="absolute top-1/2 left-3 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/90 text-charcoal shadow-[var(--shadow-subtle)] hover:bg-white sm:flex"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() => setImgIndex((i) => (i + 1) % images.length)}
                      className="absolute top-1/2 right-3 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/90 text-charcoal shadow-[var(--shadow-subtle)] hover:bg-white sm:flex"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Product Info & Variant Selector */}
          <div className="lg:col-span-5">
            <p className="eyebrow eyebrow-tick mb-2">{product.categoryName}</p>
            <h1 className="section-heading text-3xl sm:text-4xl">{product.name}</h1>

            <div className="mt-3 flex items-baseline gap-3">
              <span
                className={cn(
                  "text-2xl font-semibold",
                  discount > 0 ? "text-bottle" : "text-charcoal"
                )}
              >
                {formatMoney(activePriceMinor)}
              </span>
              {discount > 0 && product.compareAtPriceMinor && (
                <span className="text-base text-ink-muted line-through">
                  {formatMoney(product.compareAtPriceMinor)}
                </span>
              )}
            </div>

            {product.shortDescription && (
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                {product.shortDescription}
              </p>
            )}

            {/* Color Selector */}
            {colors.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-semibold text-charcoal">
                  Color: <span className="font-normal text-ink-muted">{selectedColor}</span>
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  {colors.map((c) => {
                    const active = c.name === selectedColor;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => handleColorSelect(c.name)}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                          active
                            ? "border-bottle bg-sage/55 text-forest"
                            : "border-line-strong bg-surface text-charcoal hover:border-bottle"
                        )}
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/20"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selector */}
            <div className="mt-6">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-charcoal">
                  Size: <span className="font-normal text-ink-muted">{selectedSize}</span>
                </p>
                <SizeGuideDialog chartKey={product.sizeGuideKey} />
              </div>

              <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-5">
                {sizes.map((sz) => {
                  const variant = product.variants.find(
                    (v) => v.color === selectedColor && v.size === sz
                  );
                  const available = Boolean(variant && variant.stock > 0);
                  const active = sz === selectedSize;

                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={!variant}
                      onClick={() => {
                        setSelectedSize(sz);
                        setQty(1);
                      }}
                      className={cn(
                        "h-11 rounded-[12px] border text-xs font-semibold transition-all",
                        active
                          ? "border-bottle bg-bottle text-white"
                          : available
                            ? "border-line-strong bg-surface text-charcoal hover:border-bottle"
                            : "border-line bg-subtle/60 text-ink-muted/60 line-through"
                      )}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>

              <p className="mt-2.5 flex items-center gap-1.5 text-xs">
                {canAdd ? (
                  <>
                    <CheckCircle2 className="size-3.5 text-[#0F7652]" />
                    <span className="font-medium text-[#0F7652]">
                      In stock ({maxStock} available)
                    </span>
                  </>
                ) : (
                  <span className="font-medium text-destructive">
                    Currently sold out in {selectedColor} · {selectedSize}
                  </span>
                )}
              </p>
            </div>

            {/* Quantity & Primary CTA */}
            <div ref={primaryCtaRef} className="mt-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 items-center rounded-full border border-line-strong bg-surface px-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={!canAdd || qty <= 1}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="flex size-10 items-center justify-center rounded-full text-charcoal hover:bg-sage/40 disabled:opacity-35"
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-semibold">{qty}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={!canAdd || qty >= maxStock}
                    onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
                    className="flex size-10 items-center justify-center rounded-full text-charcoal hover:bg-sage/40 disabled:opacity-35"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>

                <Button
                  type="button"
                  disabled={!canAdd}
                  onClick={handleAddToBag}
                  variant="brand"
                  size="pill"
                  className="flex-1"
                >
                  <ShoppingBag className="size-4" />
                  {canAdd ? "Add to Bag" : "Sold Out"}
                </Button>

                <button
                  type="button"
                  aria-label={saved ? "Remove from saved" : "Save piece"}
                  onClick={() => {
                    const next = toggleWishlist(product.id);
                    toast.success(next ? "Saved to wishlist" : "Removed from wishlist");
                  }}
                  className="flex size-12 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-charcoal transition-colors hover:border-bottle"
                >
                  <Heart
                    className={cn("size-4.5", saved && "fill-bottle text-bottle")}
                  />
                </button>
              </div>
            </div>

            {/* Structured Fashion Details Accordions */}
            <Accordion type="single" collapsible defaultValue="desc" className="mt-8 border-t border-line">
              <AccordionItem value="desc">
                <AccordionTrigger>Description</AccordionTrigger>
                <AccordionContent>{product.description}</AccordionContent>
              </AccordionItem>

              {product.fabricAndCare?.composition && (
                <AccordionItem value="fabric">
                  <AccordionTrigger>Fabric & Fit</AccordionTrigger>
                  <AccordionContent className="space-y-1.5">
                    <p>
                      <strong className="text-charcoal">Fabric:</strong>{" "}
                      {product.fabricAndCare.composition}
                    </p>
                    {product.fabricAndCare.fit && (
                      <p>
                        <strong className="text-charcoal">Fit:</strong>{" "}
                        {product.fabricAndCare.fit}
                      </p>
                    )}
                    {product.fabricAndCare.modelInfo && (
                      <p>{product.fabricAndCare.modelInfo}</p>
                    )}
                  </AccordionContent>
                </AccordionItem>
              )}

              {product.fabricAndCare?.care && product.fabricAndCare.care.length > 0 && (
                <AccordionItem value="care">
                  <AccordionTrigger>Care Instructions</AccordionTrigger>
                  <AccordionContent>
                    <ul className="list-disc space-y-1 ps-4">
                      {product.fabricAndCare.care.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              )}

              <AccordionItem value="delivery">
                <AccordionTrigger>Delivery & Exchanges</AccordionTrigger>
                <AccordionContent>
                  Cash on Delivery across Bangladesh. Easy 7-day size exchanges on unworn items with original tags.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>
      </div>

      {relatedProducts.length > 0 && (
        <ProductRail
          eyebrow="Complete the Look"
          title="You May Also Like"
          href="/shop"
          products={relatedProducts}
        />
      )}

      {/* Mobile Sticky Add-to-Bag Bar */}
      {showStickyBar && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-elevated)] backdrop-blur-sm md:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-charcoal">
                {product.name}
              </p>
              <p className="text-sm font-semibold text-bottle">
                {formatMoney(activePriceMinor)} · {selectedSize}
              </p>
            </div>
            <Button
              type="button"
              disabled={!canAdd}
              onClick={handleAddToBag}
              variant="brand"
              size="pill-sm"
            >
              <ShoppingBag className="size-3.5" />
              {canAdd ? "Add to Bag" : "Sold Out"}
            </Button>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="max-w-3xl border-0 bg-forest p-2 sm:p-4">
          <DialogTitle className="sr-only">{product.name}</DialogTitle>
          <div className="relative aspect-[3/4] max-h-[82svh] w-full overflow-hidden rounded-xl bg-subtle">
            {currentImage && (
              <Image
                src={currentImage.publicId}
                alt={currentImage.alt || product.name}
                fill
                sizes="90vw"
                className="object-contain"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
