"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Truck,
  XCircle,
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
import { LoadingButton } from "@/components/motion/LoadingButton";
import { ProductRail } from "@/components/storefront/ProductRail";
import { SizeGuideDialog } from "@/components/product/SizeGuideDialog";
import type { RectLike } from "@/lib/productZoomMath";

const ProductImageViewer = dynamic(
  () =>
    import("@/components/product/ProductImageViewer").then(
      (m) => m.ProductImageViewer
    ),
  { ssr: false }
);
import { discountPercent, formatMoney } from "@/lib/money";
import { useBuyNowStore } from "@/stores/useBuyNowStore";
import { useCartStore } from "@/stores/useCartStore";
import { useUiStore } from "@/stores/useUiStore";
import { useWishlistStore } from "@/stores/useWishlistStore";
import { cn } from "@/lib/utils";
import type { ProductDTO, SiteSettingsDTO } from "@/types/storefront";

const RECENTLY_VIEWED_KEY = "dekoy:recently-viewed";

export function ProductDetailView({
  product,
  relatedProducts,
  catalogProducts = [],
  siteSettings,
}: {
  product: ProductDTO;
  relatedProducts: ProductDTO[];
  catalogProducts?: ProductDTO[];
  siteSettings?: SiteSettingsDTO;
}) {
  const router = useRouter();
  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const setBuyNowItem = useBuyNowStore((s) => s.setItem);
  const openCart = useUiStore((s) => s.openCart);
  const saved = useWishlistStore((s) => s.productIds.includes(product.id));
  const toggleWishlist = useWishlistStore((s) => s.toggle);

  const colors = useMemo(() => {
    const map = new Map<string, { hex: string; hasStock: boolean }>();
    product.variants.forEach((v) => {
      const prev = map.get(v.color);
      map.set(v.color, {
        hex: v.colorHex,
        hasStock: Boolean(prev?.hasStock || v.stock > 0),
      });
    });
    return Array.from(map.entries()).map(([name, info]) => ({
      name,
      hex: info.hex,
      hasStock: info.hasStock,
    }));
  }, [product.variants]);

  const sizes = useMemo(() => {
    const set = new Set<string>();
    product.variants.forEach((v) => set.add(v.size));
    return Array.from(set);
  }, [product.variants]);

  const firstInStock = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [selectedColor, setSelectedColor] = useState(firstInStock?.color ?? "");
  const [selectedSize, setSelectedSize] = useState(firstInStock?.size ?? "");
  const [qty, setQty] = useState(1);
  const [imgIndex, setImgIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [viewerAnimating, setViewerAnimating] = useState(false);
  const [viewerOriginRect, setViewerOriginRect] = useState<RectLike | null>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [bagActionState, setBagActionState] = useState<"idle" | "added">("idle");
  const [buyNowPending, setBuyNowPending] = useState(false);
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);
  const bagResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (bagResetTimerRef.current !== null) {
        window.clearTimeout(bagResetTimerRef.current);
      }
    };
  }, []);

  const primaryCtaRef = useRef<HTMLDivElement>(null);
  const mainImageRef = useRef<HTMLDivElement>(null);
  const mainImageTriggerRef = useRef<HTMLButtonElement>(null);
  const touchStartX = useRef<number | null>(null);
  const justSwipedRef = useRef(false);

  const measureMainImageRect = (): RectLike | null => {
    const el = mainImageRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };

  const openViewer = () => {
    if (justSwipedRef.current) {
      justSwipedRef.current = false;
      return;
    }
    setViewerOriginRect(measureMainImageRect());
    setViewerAnimating(true);
    setLightboxOpen(true);
  };

  // Sticky mobile bar observer (only shows when primary CTAs scroll out of view)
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

  // Hydrate & persist current product into Recently Viewed in localStorage (SSR-safe)
  useEffect(() => {
    let rafId = 0;
    try {
      const raw = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
      const parsed: string[] = raw ? JSON.parse(raw) : [];
      const prior = parsed.filter((s) => s && s !== product.slug).slice(0, 8);
      rafId = window.requestAnimationFrame(() => setRecentSlugs(prior));
      const updated = [product.slug, ...parsed.filter((s) => s && s !== product.slug)].slice(
        0,
        10
      );
      window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [product.slug]);

  const recentlyViewedProducts = useMemo(() => {
    if (recentSlugs.length === 0 || catalogProducts.length === 0) return [];
    const bySlug = new Map(catalogProducts.map((p) => [p.slug, p]));
    return recentSlugs
      .map((s) => bySlug.get(s))
      .filter((p): p is ProductDTO => Boolean(p && p.id !== product.id))
      .slice(0, 4);
  }, [recentSlugs, catalogProducts, product.id]);

  const activeVariant = useMemo(
    () =>
      product.variants.find(
        (v) => v.color === selectedColor && v.size === selectedSize
      ) ?? null,
    [product.variants, selectedColor, selectedSize]
  );

  // Variant-aware gallery: prioritize active variant image or color-matched images
  const galleryImages = useMemo(() => {
    const base = product.images ?? [];
    const colorMatches = base.filter(
      (img) => img.color && img.color.toLowerCase() === selectedColor.toLowerCase()
    );
    const list = colorMatches.length > 0 ? colorMatches : base;
    if (activeVariant?.image) {
      const exists = list.some((i) => i.publicId === activeVariant.image);
      if (!exists) {
        return [
          {
            publicId: activeVariant.image,
            alt: `${product.name} — ${activeVariant.color}`,
            color: activeVariant.color,
            sortOrder: -1,
          },
          ...list,
        ];
      }
    }
    return list;
  }, [product.images, product.name, selectedColor, activeVariant]);

  const safeImgIndex = galleryImages.length > 0 ? imgIndex % galleryImages.length : 0;
  const currentImage = galleryImages[safeImgIndex] ?? galleryImages[0];

  const activePriceMinor = activeVariant?.priceOverrideMinor ?? product.priceMinor;
  const discount = discountPercent(activePriceMinor, product.compareAtPriceMinor);
  const maxStock = activeVariant?.stock ?? 0;

  // Cart-aware remaining stock limit
  const qtyAlreadyInBag = useMemo(() => {
    if (!activeVariant) return 0;
    const key = `${product.id}:${activeVariant.sku}`;
    return cartItems.find((i) => i.key === key)?.quantity ?? 0;
  }, [cartItems, product.id, activeVariant]);

  const remainingAddable = Math.max(0, maxStock - qtyAlreadyInBag);
  const canAdd = Boolean(activeVariant && maxStock > 0 && remainingAddable > 0);
  const isOutOfStock = !activeVariant || maxStock <= 0;

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    setImgIndex(0);
    const match =
      product.variants.find((v) => v.color === color && v.size === selectedSize && v.stock > 0) ??
      product.variants.find((v) => v.color === color && v.stock > 0) ??
      product.variants.find((v) => v.color === color);
    if (match) setSelectedSize(match.size);
    setQty(1);
  };

  const addSelectedVariant = (): boolean => {
    if (!activeVariant || activeVariant.stock <= 0) {
      toast.error("This size and color combination is currently sold out.");
      return false;
    }
    if (remainingAddable <= 0) {
      toast.info("Maximum available quantity for this variant is already in your bag.");
      return true;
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
      image: activeVariant.image || galleryImages[0]?.publicId,
      unitPriceMinor: activePriceMinor,
      quantity: Math.min(qty, remainingAddable),
      maxStock: activeVariant.stock,
    });
    return true;
  };

  const handleAddToBag = () => {
    if (!addSelectedVariant()) return;
    setBagActionState("added");
    if (bagResetTimerRef.current !== null) {
      window.clearTimeout(bagResetTimerRef.current);
    }
    bagResetTimerRef.current = window.setTimeout(() => {
      setBagActionState("idle");
    }, 1400);
    toast.success(`Added ${product.name} (${selectedSize}) to bag`);
    openCart();
  };

  const handleBuyNow = () => {
    if (buyNowPending) return;
    if (!activeVariant || activeVariant.stock <= 0) {
      toast.error("This size and color combination is currently sold out.");
      return;
    }
    setBuyNowPending(true);
    setBuyNowItem({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      categoryName: product.categoryName,
      sku: activeVariant.sku,
      size: activeVariant.size,
      color: activeVariant.color,
      colorHex: activeVariant.colorHex,
      image: activeVariant.image || galleryImages[0]?.publicId,
      unitPriceMinor: activePriceMinor,
      quantity: Math.min(qty, activeVariant.stock),
      maxStock: activeVariant.stock,
    });
    router.push("/checkout?mode=buy-now");
  };

  // Dynamic delivery & exchange details from SiteSettings
  const activeDeliveryZones = (siteSettings?.deliveryZones ?? []).filter(
    (z) => z.isActive !== false
  );
  const activePaymentMethod = (siteSettings?.paymentMethods ?? []).find(
    (m) => m.isActive
  );
  const returnPolicyCopy = siteSettings?.returnPolicy?.trim() || "";
  const cancellationPolicyCopy = siteSettings?.cancellationPolicy?.trim() || "";

  const primaryCollection = product.collectionSlugs?.[0];

  return (
    <>
      <div className="page-container pt-5 pb-24 md:pt-8 md:pb-14">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex flex-wrap items-center gap-2 text-xs text-ink-muted"
        >
          <Link href="/" className="hover:text-bottle">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/collections/${product.categorySlug}`} className="hover:text-bottle">
            {product.categoryName}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-charcoal">{product.name}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left: Balanced Sticky Product Gallery */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 lg:self-start">
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              {galleryImages.length > 1 && (
                <div className="flex gap-2.5 overflow-x-auto pb-1 sm:w-20 sm:flex-col sm:pb-0">
                  {galleryImages.map((img, i) => (
                    <button
                      key={`${img.publicId}-${i}`}
                      type="button"
                      onClick={() => setImgIndex(i)}
                      aria-label={`View image ${i + 1}`}
                      aria-current={i === safeImgIndex ? "true" : undefined}
                      className={cn(
                        "relative aspect-[3/4] w-16 shrink-0 overflow-hidden rounded-[10px] border-2 bg-subtle transition-all duration-[180ms] sm:w-full",
                        i === safeImgIndex
                          ? "border-bottle opacity-100"
                          : "border-transparent opacity-65 hover:opacity-100"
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
                ref={mainImageRef}
                onKeyDown={(e) => {
                  if (galleryImages.length <= 1) return;
                  if (e.key === "ArrowRight")
                    setImgIndex((i) => (i + 1) % galleryImages.length);
                  if (e.key === "ArrowLeft")
                    setImgIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length);
                }}
                onTouchStart={(e) => {
                  touchStartX.current = e.touches[0]?.clientX ?? null;
                  justSwipedRef.current = false;
                }}
                onTouchEnd={(e) => {
                  if (galleryImages.length <= 1 || touchStartX.current === null) return;
                  const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                  if (Math.abs(dx) > 40) {
                    justSwipedRef.current = true;
                    setImgIndex((i) =>
                      dx < 0
                        ? (i + 1) % galleryImages.length
                        : (i - 1 + galleryImages.length) % galleryImages.length
                    );
                  }
                  touchStartX.current = null;
                }}
                className="group/pdp-stage relative aspect-[3/4] max-h-[76svh] flex-1 overflow-hidden rounded-[12px] bg-subtle outline-none"
              >
                <button
                  ref={mainImageTriggerRef}
                  type="button"
                  onClick={openViewer}
                  aria-label={`Inspect ${product.name} in fullscreen zoom viewer`}
                  data-testid="pdp-main-image-trigger"
                  className="relative block h-full w-full cursor-zoom-in overflow-hidden text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-bottle"
                >
                  {currentImage && (
                    <Image
                      key={currentImage.publicId}
                      src={currentImage.publicId}
                      alt={currentImage.alt || product.name}
                      fill
                      priority
                      sizes="(min-width: 1024px) 52vw, 100vw"
                      style={{
                        opacity: viewerAnimating ? 0 : 1,
                        transitionProperty: "transform",
                      }}
                      className="hover-pdp-zoom object-cover"
                    />
                  )}

                  {/* Minimal floating expand cue */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-3 right-3 flex size-10 items-center justify-center rounded-full border border-charcoal/10 bg-ivory/90 text-charcoal transition-colors duration-[180ms] group-hover/pdp-stage:border-bottle/30 group-hover/pdp-stage:bg-white group-hover/pdp-stage:text-bottle"
                  >
                    <Expand className="size-4" />
                  </span>
                </button>

                <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-1.5">
                  {discount > 0 && <Badge variant="default">−{discount}%</Badge>}
                  {product.badge && <Badge variant="ivory">{product.badge}</Badge>}
                </div>

                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={(e) => {
                        e.stopPropagation();
                        setImgIndex(
                          (i) => (i - 1 + galleryImages.length) % galleryImages.length
                        );
                      }}
                      className="absolute top-1/2 left-3 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/10 bg-ivory/90 text-charcoal transition-colors duration-[180ms] hover:border-bottle/30 hover:bg-white hover:text-bottle sm:flex"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={(e) => {
                        e.stopPropagation();
                        setImgIndex((i) => (i + 1) % galleryImages.length);
                      }}
                      className="absolute top-1/2 right-3 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/10 bg-ivory/90 text-charcoal transition-colors duration-[180ms] hover:border-bottle/30 hover:bg-white hover:text-bottle sm:flex"
                    >
                      <ChevronRight className="size-4" />
                    </button>

                    {/* Mobile swipe dots (accessible >=28x40 hit targets around visual dots) */}
                    <div className="absolute inset-x-0 bottom-1.5 z-10 flex justify-center gap-0.5 sm:hidden">
                      {galleryImages.map((img, i) => (
                        <button
                          key={`dot-${img.publicId}-${i}`}
                          type="button"
                          aria-label={`Image ${i + 1}`}
                          aria-current={i === safeImgIndex ? "true" : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            setImgIndex(i);
                          }}
                          className="flex min-h-10 min-w-7 items-center justify-center px-1"
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "block h-1.5 rounded-full transition-opacity duration-200",
                              i === safeImgIndex
                                ? "w-5 bg-ivory opacity-100"
                                : "w-1.5 bg-ivory opacity-55"
                            )}
                          />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Product Info, Variant Selectors & Purchasing Actions */}
          <div className="lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <p className="eyebrow eyebrow-tick">{product.categoryName}</p>
              {primaryCollection && (
                <Link
                  href={`/collections/${primaryCollection}`}
                  className="rounded-full bg-sage/60 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-forest hover:bg-sage"
                >
                  {primaryCollection.replace(/-/g, " ")}
                </Link>
              )}
            </div>

            <h1 className="section-heading text-[26px] sm:text-[32px] lg:text-[36px]">
              {product.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span
                className={cn(
                  "text-2xl font-bold tracking-tight",
                  discount > 0 ? "text-bottle" : "text-charcoal"
                )}
              >
                {formatMoney(activePriceMinor)}
              </span>
              {discount > 0 && product.compareAtPriceMinor && (
                <>
                  <span className="text-base text-ink-muted line-through">
                    {formatMoney(product.compareAtPriceMinor)}
                  </span>
                  <Badge variant="sage">Save {discount}%</Badge>
                </>
              )}
            </div>

            {product.shortDescription && (
              <p className="mt-3.5 text-[15px] leading-relaxed text-ink-muted">
                {product.shortDescription}
              </p>
            )}

            {/* Color Selector */}
            {colors.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-semibold text-charcoal">
                  Color: <span className="font-normal text-ink-muted">{selectedColor}</span>
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {colors.map((c) => {
                    const active = c.name === selectedColor;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => handleColorSelect(c.name)}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-all duration-[120ms]",
                          active
                            ? "border-bottle bg-sage/55 text-forest ring-1 ring-bottle/30"
                            : c.hasStock
                              ? "border-line-strong bg-surface text-charcoal hover:border-bottle"
                              : "border-line bg-subtle/70 text-ink-muted line-through"
                        )}
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/20"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                        {!c.hasStock && <span className="sr-only">(Sold out)</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selector (8px hybrid radius) */}
            <div className="mt-6">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-charcoal">
                  Size: <span className="font-normal text-ink-muted">{selectedSize}</span>
                </p>
                <SizeGuideDialog
                  chartKey={product.sizeGuideKey}
                  sizeGuides={siteSettings?.sizeGuides}
                />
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
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedSize(sz);
                        setQty(1);
                      }}
                      className={cn(
                        "h-11 rounded-[8px] border text-xs font-semibold transition-all duration-[120ms]",
                        active
                          ? "border-bottle bg-bottle text-white"
                          : available
                            ? "border-line-strong bg-surface text-charcoal hover:border-bottle"
                            : "border-line bg-subtle/60 text-ink-muted/65 line-through"
                      )}
                    >
                      {sz}
                      {!available && <span className="sr-only"> (Unavailable)</span>}
                    </button>
                  );
                })}
              </div>

              {/* Clean availability status (never exposes sensitive warehouse inventory totals) */}
              <p className="mt-2.5 flex items-center gap-1.5 text-xs">
                {isOutOfStock ? (
                  <>
                    <XCircle className="size-3.5 text-destructive" aria-hidden="true" />
                    <span className="font-semibold text-destructive">
                      Out of stock in {selectedColor} · {selectedSize}
                    </span>
                  </>
                ) : remainingAddable <= 0 ? (
                  <>
                    <CheckCircle2 className="size-3.5 text-bottle" aria-hidden="true" />
                    <span className="font-medium text-bottle">
                      In stock · Maximum available already in your bag
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-3.5 text-[#0F7652]" aria-hidden="true" />
                    <span className="font-semibold text-[#0F7652]">
                      {maxStock <= 3 ? "Limited stock available" : "In stock · Ready to ship"}
                    </span>
                  </>
                )}
              </p>
            </div>

            {/* Quantity + Add to Bag + Buy Now */}
            <div ref={primaryCtaRef} className="mt-6 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-12 sm:h-[52px] items-center rounded-full border border-line-strong bg-surface px-1">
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
                    disabled={!canAdd || qty >= remainingAddable}
                    onClick={() => setQty((q) => Math.min(remainingAddable, q + 1))}
                    className="flex size-10 items-center justify-center rounded-full text-charcoal hover:bg-sage/40 disabled:opacity-35"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>

                <LoadingButton
                  type="button"
                  disabled={isOutOfStock}
                  isSuccess={bagActionState === "added"}
                  successText="Added to Bag"
                  onClick={handleAddToBag}
                  variant="brand"
                  size="pill"
                  className="flex-1"
                >
                  <ShoppingBag className="size-4" />
                  {isOutOfStock ? "Sold Out" : "Add to Bag"}
                </LoadingButton>

                <button
                  type="button"
                  aria-label={saved ? "Remove from saved" : "Save piece"}
                  aria-pressed={saved}
                  onClick={() => {
                    const next = toggleWishlist(product.id);
                    toast.success(next ? "Saved to wishlist" : "Removed from wishlist");
                  }}
                  className="flex size-12 sm:size-[52px] shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-charcoal transition-colors duration-[180ms] hover:border-bottle"
                >
                  <Heart
                    className={cn("size-4.5", saved && "fill-bottle text-bottle")}
                  />
                </button>
              </div>

              <LoadingButton
                type="button"
                disabled={isOutOfStock}
                isLoading={buyNowPending}
                loadingText="Proceeding..."
                onClick={handleBuyNow}
                variant="brand-forest"
                size="pill"
                className="group w-full"
              >
                Buy Now
                <ArrowRight className="cta-arrow size-4" />
              </LoadingButton>
            </div>

            {/* Dynamic Delivery & Exchange Quick Summary */}
            {(activeDeliveryZones.length > 0 || activePaymentMethod || returnPolicyCopy) && (
              <div className="mt-6 grid gap-2.5 rounded-[12px] border border-line bg-surface p-4 text-xs">
                {(activeDeliveryZones.length > 0 || activePaymentMethod) && (
                  <div className="flex items-start gap-2.5">
                    <Truck className="mt-0.5 size-4 shrink-0 text-bottle" />
                    <div>
                      <p className="font-semibold text-charcoal">
                        {activePaymentMethod?.label || "Delivery Options"}
                      </p>
                      {activeDeliveryZones.length > 0 && (
                        <p className="mt-0.5 text-ink-muted">
                          {activeDeliveryZones
                            .map(
                              (z) =>
                                `${z.name}: ${formatMoney(z.feeMinor)}${z.estimatedDays ? ` (${z.estimatedDays})` : ""}`
                            )
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {returnPolicyCopy && (
                  <div
                    className={cn(
                      "flex items-start gap-2.5",
                      (activeDeliveryZones.length > 0 || activePaymentMethod) &&
                        "border-t border-line pt-2.5"
                    )}
                  >
                    <RefreshCw className="mt-0.5 size-4 shrink-0 text-bottle" />
                    <div>
                      <p className="font-semibold text-charcoal">Exchange &amp; Cancellation</p>
                      <p className="mt-0.5 text-ink-muted">{returnPolicyCopy}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Structured Fashion Details Accordions */}
            <h2 className="sr-only">Product details and specifications</h2>
            <Accordion
              type="single"
              collapsible
              defaultValue="desc"
              className="mt-7 border-t border-line"
            >
              <AccordionItem value="desc">
                <AccordionTrigger>Description</AccordionTrigger>
                <AccordionContent className="text-[15px] leading-relaxed">
                  {product.description}
                </AccordionContent>
              </AccordionItem>

              {(product.fabricAndCare?.composition ||
                product.fabricAndCare?.fit ||
                product.fabricAndCare?.modelInfo) && (
                <AccordionItem value="fabric">
                  <AccordionTrigger>Fabric & Fit</AccordionTrigger>
                  <AccordionContent className="space-y-1.5">
                    {product.fabricAndCare.composition && (
                      <p>
                        <strong className="text-charcoal">Fabric:</strong>{" "}
                        {product.fabricAndCare.composition}
                      </p>
                    )}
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

              {(returnPolicyCopy ||
                cancellationPolicyCopy ||
                (siteSettings?.freeDeliveryThresholdMinor ?? 0) > 0) && (
                <AccordionItem value="delivery">
                  <AccordionTrigger>Delivery &amp; Exchanges</AccordionTrigger>
                  <AccordionContent className="space-y-1.5">
                    {returnPolicyCopy && <p>{returnPolicyCopy}</p>}
                    {cancellationPolicyCopy && <p>{cancellationPolicyCopy}</p>}
                    {(siteSettings?.freeDeliveryThresholdMinor ?? 0) > 0 && (
                      <p className="font-medium text-bottle">
                        Complimentary delivery on orders over{" "}
                        {formatMoney(siteSettings?.freeDeliveryThresholdMinor ?? 0)}.
                      </p>
                    )}
                  </AccordionContent>
                </AccordionItem>
              )}
            </Accordion>
          </div>
        </div>
      </div>

      {relatedProducts.length > 0 && (
        <ProductRail
          eyebrow="Recommended For You"
          title="You May Also Like"
          href="/shop"
          products={relatedProducts}
        />
      )}

      {recentlyViewedProducts.length > 0 && (
        <ProductRail
          eyebrow="Your History"
          title="Recently Viewed"
          href="/shop"
          products={recentlyViewedProducts}
        />
      )}

      {/* Non-obstructive Mobile Sticky Purchase Bar */}
      {showStickyBar && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/96 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-elevated)] backdrop-blur-sm md:hidden">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-charcoal">
                {product.name}
              </p>
              <p className="text-sm font-bold text-bottle">
                {formatMoney(activePriceMinor)} · {selectedSize}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddToBag}
                variant="brand"
                size="pill-sm"
              >
                <ShoppingBag className="size-3.5" />
                {isOutOfStock ? "Sold Out" : "Add"}
              </Button>
              {!isOutOfStock && (
                <Button
                  type="button"
                  onClick={handleBuyNow}
                  variant="brand-forest"
                  size="pill-sm"
                >
                  Buy Now
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Immersive Product Image Viewer (dynamically loaded on first click) */}
      {(lightboxOpen || viewerAnimating) && (
        <ProductImageViewer
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          onExitComplete={() => setViewerAnimating(false)}
          images={galleryImages}
          activeIndex={safeImgIndex}
          onIndexChange={setImgIndex}
          productName={product.name}
          initialOriginRect={viewerOriginRect}
          getOriginRect={measureMainImageRect}
          returnFocusRef={mainImageTriggerRef}
        />
      )}
    </>
  );
}
