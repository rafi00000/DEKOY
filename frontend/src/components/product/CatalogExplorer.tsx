"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
import { PRODUCT_GRID_CLASS } from "@/components/product/ProductCardSkeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { CategoryDTO, ProductDTO } from "@/types/storefront";

type SortKey = "featured" | "price-asc" | "price-desc" | "newest";

export function CatalogExplorer({
  products,
  categories,
  lockedCategory,
  initialQuery = "",
}: {
  products: ProductDTO[];
  categories: CategoryDTO[];
  lockedCategory?: string;
  initialQuery?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedCategory = lockedCategory || searchParams.get("category") || "";
  const selectedSize = searchParams.get("size") || "";
  const selectedColor = searchParams.get("color") || "";
  const inStockOnly = searchParams.get("inStock") === "1";
  const minPrice = searchParams.get("minPrice") || "";
  const maxPrice = searchParams.get("maxPrice") || "";
  const sort = (searchParams.get("sort") as SortKey) || "featured";
  const q = searchParams.get("q") || initialQuery;

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const clearAll = () => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.variants.forEach((v) => set.add(v.size)));
    const order = ["XS", "S", "M", "L", "XL", "XXL", "One Size"];
    return Array.from(set).sort(
      (a, b) => (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b))
    );
  }, [products]);

  const availableColors = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => p.variants.forEach((v) => map.set(v.color, v.colorHex)));
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [products]);

  const filtered = useMemo(() => {
    let list = products;
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(needle) ||
          p.categoryName.toLowerCase().includes(needle) ||
          p.description.toLowerCase().includes(needle)
      );
    }
    if (selectedCategory) {
      list = list.filter((p) => p.categorySlug === selectedCategory);
    }
    if (selectedSize) {
      list = list.filter((p) =>
        p.variants.some((v) => v.size === selectedSize && (!inStockOnly || v.stock > 0))
      );
    }
    if (selectedColor) {
      list = list.filter((p) =>
        p.variants.some((v) => v.color === selectedColor && (!inStockOnly || v.stock > 0))
      );
    }
    if (inStockOnly) {
      list = list.filter((p) => p.variants.some((v) => v.stock > 0));
    }
    if (minPrice && Number.isFinite(Number(minPrice))) {
      const minMinor = Number(minPrice) * 100;
      list = list.filter((p) => p.priceMinor >= minMinor);
    }
    if (maxPrice && Number.isFinite(Number(maxPrice))) {
      const maxMinor = Number(maxPrice) * 100;
      list = list.filter((p) => p.priceMinor <= maxMinor);
    }

    const sorted = [...list];
    if (sort === "price-asc") sorted.sort((a, b) => a.priceMinor - b.priceMinor);
    if (sort === "price-desc") sorted.sort((a, b) => b.priceMinor - a.priceMinor);
    if (sort === "newest") {
      sorted.sort((a, b) => Number(b.isNewArrival) - Number(a.isNewArrival));
    }
    return sorted;
  }, [
    products,
    q,
    selectedCategory,
    selectedSize,
    selectedColor,
    inStockOnly,
    minPrice,
    maxPrice,
    sort,
  ]);

  const activeChips: Array<{ key: string; label: string }> = [
    ...(!lockedCategory && selectedCategory
      ? [{ key: "category", label: `Category: ${selectedCategory}` }]
      : []),
    ...(selectedSize ? [{ key: "size", label: `Size: ${selectedSize}` }] : []),
    ...(selectedColor ? [{ key: "color", label: `Color: ${selectedColor}` }] : []),
    ...(inStockOnly ? [{ key: "inStock", label: "In stock only" }] : []),
    ...(minPrice ? [{ key: "minPrice", label: `Min ৳${minPrice}` }] : []),
    ...(maxPrice ? [{ key: "maxPrice", label: `Max ৳${maxPrice}` }] : []),
  ];

  const filterPanelBody = (
    <div className="space-y-6 overflow-y-auto px-5 py-4">
      {!lockedCategory && (
        <div>
          <p className="eyebrow mb-3">Category</p>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const active = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => updateParam("category", active ? null : cat.slug)}
                  className={cn(
                    "h-9 rounded-full border px-4 text-xs font-semibold transition-colors",
                    active
                      ? "border-bottle bg-bottle text-white"
                      : "border-line-strong bg-ivory text-charcoal hover:border-bottle"
                  )}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <p className="eyebrow mb-3">Size</p>
        <div className="flex flex-wrap gap-2">
          {availableSizes.map((sz) => {
            const active = selectedSize === sz;
            return (
              <button
                key={sz}
                type="button"
                onClick={() => updateParam("size", active ? null : sz)}
                className={cn(
                  "h-10 min-w-11 rounded-[8px] border px-3.5 text-xs font-semibold transition-colors duration-[120ms]",
                  active
                    ? "border-bottle bg-bottle text-white"
                    : "border-line-strong bg-ivory text-charcoal hover:border-bottle"
                )}
              >
                {sz}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="eyebrow mb-3">Color</p>
        <div className="flex flex-wrap gap-2">
          {availableColors.map((col) => {
            const active = selectedColor === col.name;
            return (
              <button
                key={col.name}
                type="button"
                onClick={() => updateParam("color", active ? null : col.name)}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-bottle bg-bottle text-white"
                    : "border-line-strong bg-ivory text-charcoal hover:border-bottle"
                )}
              >
                <span
                  className="size-3 rounded-full border border-black/20"
                  style={{ backgroundColor: col.hex }}
                />
                {col.name}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="eyebrow mb-3">Price (BDT)</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="filter-min-price">Min (৳)</Label>
            <Input
              id="filter-min-price"
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => updateParam("minPrice", e.target.value || null)}
              placeholder="0"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-max-price">Max (৳)</Label>
            <Input
              id="filter-max-price"
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => updateParam("maxPrice", e.target.value || null)}
              placeholder="5000"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-line bg-ivory px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-charcoal">In stock only</p>
          <p className="text-xs text-ink-muted">Hide sold-out pieces</p>
        </div>
        <Switch
          checked={inStockOnly}
          onCheckedChange={(checked) => updateParam("inStock", checked ? "1" : null)}
        />
      </div>
    </div>
  );

  return (
    <div>
      {/* Sticky Filter & Sort Toolbar */}
      <div className="mb-6 flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="brand-outline" size="pill-sm">
                <SlidersHorizontal className="size-3.5" />
                Filter
                {activeChips.length > 0 && (
                  <span className="ms-0.5 flex size-5 items-center justify-center rounded-full bg-bottle text-[11px] text-white">
                    {activeChips.length}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="md:hidden">
              <SheetHeader className="border-b border-line">
                <SheetTitle>Filter & Refine</SheetTitle>
                <SheetDescription>
                  Narrow down by category, size, color, or budget.
                </SheetDescription>
              </SheetHeader>
              {filterPanelBody}
              <div className="flex items-center gap-3 border-t border-line p-4">
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill"
                  onClick={clearAll}
                  className="flex-1"
                >
                  Clear All
                </Button>
                <Button
                  type="button"
                  variant="brand"
                  size="pill"
                  onClick={() => setDrawerOpen(false)}
                  className="flex-1"
                >
                  Show {filtered.length}
                </Button>
              </div>
            </SheetContent>

            {/* Desktop side sheet rendered when open on md+ */}
            <SheetContent side="left" className="hidden md:flex">
              <SheetHeader className="border-b border-line">
                <SheetTitle>Filter & Refine</SheetTitle>
                <SheetDescription>
                  Narrow down by category, size, color, or budget.
                </SheetDescription>
              </SheetHeader>
              {filterPanelBody}
              <div className="mt-auto flex items-center gap-3 border-t border-line p-5">
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill"
                  onClick={clearAll}
                  className="flex-1"
                >
                  Clear All
                </Button>
                <Button
                  type="button"
                  variant="brand"
                  size="pill"
                  onClick={() => setDrawerOpen(false)}
                  className="flex-1"
                >
                  Show {filtered.length}
                </Button>
              </div>
            </SheetContent>
          </Sheet>

          {/* Quick Size Pills */}
          <div className="hidden items-center gap-1.5 sm:flex">
            {availableSizes.slice(0, 5).map((sz) => {
              const active = selectedSize === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateParam("size", active ? null : sz)}
                  className={cn(
                    "h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                    active
                      ? "border-bottle bg-bottle text-white"
                      : "border-line-strong bg-surface text-charcoal hover:border-bottle"
                  )}
                >
                  {sz}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <p className="text-xs font-medium text-ink-muted">
            {filtered.length} {filtered.length === 1 ? "piece" : "pieces"}
          </p>
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => updateParam("sort", e.target.value)}
            className="h-9 rounded-full border border-line-strong bg-surface px-4 py-0 text-xs font-semibold leading-9 text-charcoal"
          >
            <option value="featured">Featured</option>
            <option value="newest">Newest</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => updateParam(chip.key, null)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-sage px-3 text-xs font-semibold text-forest hover:bg-sage/80"
            >
              {chip.label}
              <X className="size-3.5" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="ms-1 text-xs font-semibold text-bottle underline underline-offset-4"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Product Grid */}
      {filtered.length > 0 ? (
        <div className={PRODUCT_GRID_CLASS}>
          {filtered.map((product, idx) => (
            <ProductCard key={product.id} product={product} priority={idx < 4} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No pieces match these filters"
          description="Try clearing one or more filters to see the full collection."
          action={
            <Button type="button" variant="brand" size="pill" onClick={clearAll}>
              Clear All Filters
            </Button>
          }
        />
      )}
    </div>
  );
}
