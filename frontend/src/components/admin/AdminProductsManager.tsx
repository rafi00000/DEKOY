"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { buildImageUrl } from "@/lib/imageLoader";
import { formatMoney } from "@/lib/money";
import { slugify } from "@/lib/utils";
import { ImageUploaderField } from "@/components/admin/ImageUploaderField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type {
  CategoryDTO,
  CollectionDTO,
  ProductDTO,
  ProductVariantDTO,
} from "@/types/storefront";

const PAGE_SIZE = 12;

interface VariantRow {
  sku: string;
  size: string;
  color: string;
  colorHex: string;
  stock: string;
  costBdt: string;
  priceOverrideBdt: string;
}

const EMPTY_VARIANT_ROW: VariantRow = {
  sku: "",
  size: "M",
  color: "Bottle Green",
  colorHex: "#006A4E",
  stock: "10",
  costBdt: "",
  priceOverrideBdt: "",
};

export function AdminProductsManager({
  initialProducts,
  categories,
  collections = [],
}: {
  initialProducts: ProductDTO[];
  categories: CategoryDTO[];
  collections?: CollectionDTO[];
}) {
  const router = useRouter();
  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "name" | "price_asc" | "price_desc" | "stock_asc">("newest");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [editing, setEditing] = useState<ProductDTO | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductDTO | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug ?? "hoodies");
  const [selectedCollections, setSelectedCollections] = useState<string[]>([]);
  const [costBdt, setCostBdt] = useState("850");
  const [priceBdt, setPriceBdt] = useState("1850");
  const [compareBdt, setCompareBdt] = useState("");
  const [badge, setBadge] = useState("");
  const [status, setStatus] = useState<"active" | "draft" | "archived">("active");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<string[]>([""]);
  const [composition, setComposition] = useState("");
  const [fit, setFit] = useState("");
  const [careText, setCareText] = useState("");
  const [modelInfo, setModelInfo] = useState("");
  const [sizeGuideKey, setSizeGuideKey] = useState("tops");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDesc, setSeoDesc] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [relatedProductIds, setRelatedProductIds] = useState<string[]>([]);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [variants, setVariants] = useState<VariantRow[]>([{ ...EMPTY_VARIANT_ROW }]);

  const openEditor = (p: ProductDTO | "new") => {
    if (p === "new") {
      setName("");
      setSlug("");
      setCategorySlug(categories[0]?.slug ?? "hoodies");
      setSelectedCollections([]);
      setCostBdt("850");
      setPriceBdt("1850");
      setCompareBdt("");
      setBadge("New");
      setStatus("active");
      setShortDescription("");
      setDescription("");
      setImages([""]);
      setComposition("");
      setFit("");
      setCareText("");
      setModelInfo("");
      setSizeGuideKey("tops");
      setLowStockThreshold("5");
      setSeoTitle("");
      setSeoDesc("");
      setTagsText("");
      setRelatedProductIds([]);
      setIsFeatured(false);
      setIsNewArrival(true);
      setIsBestSeller(false);
      setVariants([
        { ...EMPTY_VARIANT_ROW, sku: `DKY-${Date.now().toString().slice(-4)}-M` },
      ]);
    } else {
      setName(p.name);
      setSlug(p.slug);
      setCategorySlug(p.categorySlug);
      setSelectedCollections(p.collectionSlugs ?? []);
      setCostBdt(String(Math.round((p.costPriceMinor ?? 0) / 100)));
      setPriceBdt(String(Math.round(p.priceMinor / 100)));
      setCompareBdt(
        p.compareAtPriceMinor ? String(Math.round(p.compareAtPriceMinor / 100)) : ""
      );
      setBadge(p.badge ?? "");
      setStatus(p.status);
      setShortDescription(p.shortDescription ?? "");
      setDescription(p.description);
      setImages(
        p.images.length > 0 ? p.images.map((i) => i.publicId) : [""]
      );
      setComposition(p.fabricAndCare?.composition ?? "");
      setFit(p.fabricAndCare?.fit ?? "");
      setCareText((p.fabricAndCare?.care ?? []).join(", "));
      setModelInfo(p.fabricAndCare?.modelInfo ?? "");
      setSizeGuideKey(p.sizeGuideKey ?? "tops");
      setLowStockThreshold(String(p.lowStockThreshold ?? 5));
      setSeoTitle(p.seo?.title ?? "");
      setSeoDesc(p.seo?.description ?? "");
      setTagsText((p.tags ?? []).join(", "));
      setRelatedProductIds(p.relatedProductIds ?? []);
      setIsFeatured(Boolean(p.isFeatured));
      setIsNewArrival(Boolean(p.isNewArrival));
      setIsBestSeller(Boolean(p.isBestSeller));
      setVariants(
        p.variants.length > 0
          ? p.variants.map((v: ProductVariantDTO) => ({
              sku: v.sku,
              size: v.size,
              color: v.color,
              colorHex: v.colorHex,
              stock: String(v.stock),
              costBdt:
                v.costPriceMinor !== null && v.costPriceMinor !== undefined
                  ? String(Math.round(v.costPriceMinor / 100))
                  : "",
              priceOverrideBdt:
                v.priceOverrideMinor !== null && v.priceOverrideMinor !== undefined
                  ? String(Math.round(v.priceOverrideMinor / 100))
                  : "",
            }))
          : [{ ...EMPTY_VARIANT_ROW }]
      );
    }
    setEditing(p);
  };

  const refresh = async () => {
    const res = await fetch("/api/admin/products", { cache: "no-store" });
    if (res.ok) setProducts(await res.json());
    router.refresh();
  };

  const toggleCollection = (colSlug: string) => {
    setSelectedCollections((prev) =>
      prev.includes(colSlug) ? prev.filter((s) => s !== colSlug) : [...prev, colSlug]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const catObj = categories.find((c) => c.slug === categorySlug);
    const cleanedImages = images
      .map((img) => img.trim())
      .filter(Boolean)
      .map((publicId, idx) => ({ publicId, alt: name.trim(), sortOrder: idx }));

    const mergedCollections = Array.from(
      new Set([
        ...selectedCollections,
        ...(isNewArrival ? ["new-arrivals"] : []),
        ...(isBestSeller ? ["best-sellers"] : []),
        ...(compareBdt.trim() ? ["sale"] : []),
      ])
    );

    const payload = {
      name: name.trim(),
      slug: (slug.trim() || slugify(name)).toLowerCase(),
      categorySlug,
      categoryName: catObj?.name ?? categorySlug,
      costPriceMinor: Math.max(0, Math.round((Number(costBdt) || 0) * 100)),
      priceMinor: Math.max(0, Math.round((Number(priceBdt) || 0) * 100)),
      compareAtPriceMinor: compareBdt.trim()
        ? Math.max(0, Math.round(Number(compareBdt) * 100))
        : null,
      badge: badge.trim() || null,
      status,
      shortDescription: shortDescription.trim(),
      description: description.trim() || shortDescription.trim() || name.trim(),
      images: cleanedImages,
      collectionSlugs: mergedCollections,
      tags: tagsText
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      relatedProductIds,
      fabricAndCare: {
        composition: composition.trim() || undefined,
        fit: fit.trim() || undefined,
        care: careText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        modelInfo: modelInfo.trim() || undefined,
      },
      sizeGuideKey: sizeGuideKey.trim() || "tops",
      lowStockThreshold: Math.max(0, Math.floor(Number(lowStockThreshold) || 5)),
      seo: {
        title: seoTitle.trim(),
        description: seoDesc.trim(),
      },
      variants: variants.map((v) => ({
        sku: v.sku.trim(),
        size: v.size.trim(),
        color: v.color.trim(),
        colorHex: v.colorHex.trim() || "#006A4E",
        stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        costPriceMinor: v.costBdt.trim()
          ? Math.max(0, Math.round(Number(v.costBdt) * 100))
          : null,
        priceOverrideMinor: v.priceOverrideBdt.trim()
          ? Math.max(0, Math.round(Number(v.priceOverrideBdt) * 100))
          : null,
      })),
      isFeatured,
      isNewArrival,
      isBestSeller,
    };

    setSaving(true);
    try {
      const isNew = editing === "new";
      const url = isNew
        ? "/api/admin/products"
        : `/api/admin/products/${(editing as ProductDTO).id}`;
      const res = await fetch(url, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Failed to save product");
        return;
      }
      toast.success(isNew ? "Product created" : "Product updated");
      setEditing(null);
      await refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (p: ProductDTO) => {
    const res = await fetch(`/api/admin/products/${p.id}/duplicate`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.message || "Failed to duplicate product");
      return;
    }
    toast.success(`Duplicated "${p.name}" as draft`);
    await refresh();
  };

  const handleBulkStatus = async (nextStatus: "active" | "draft" | "archived") => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await fetch("/api/admin/products/bulk-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, status: nextStatus }),
      });
      if (!res.ok) {
        toast.error("Bulk status update failed");
        return;
      }
      toast.success(`Updated ${selectedIds.length} product(s) to ${nextStatus}`);
      setSelectedIds([]);
      await refresh();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/products/${deleteTarget.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(data.message || "Failed to delete product");
      return;
    }
    if (data.softDeleted) {
      toast.success("Product archived (referenced by historical orders)");
    } else {
      toast.success("Product permanently deleted");
    }
    await refresh();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== "all" && p.categorySlug !== categoryFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "price_asc") return a.priceMinor - b.priceMinor;
      if (sortBy === "price_desc") return b.priceMinor - a.priceMinor;
      if (sortBy === "stock_asc") {
        const sA = a.variants.reduce((s, v) => s + v.stock, 0);
        const sB = b.variants.reduce((s, v) => s + v.stock, 0);
        return sA - sB;
      }
      return 0;
    });
  }, [products, query, categoryFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Live profit preview in editor
  const previewPrice = Number(priceBdt) || 0;
  const previewCost = Number(costBdt) || 0;
  const previewGrossProfit = previewPrice - previewCost;
  const previewMargin =
    previewPrice > 0 ? ((previewGrossProfit / previewPrice) * 100).toFixed(1) : "0.0";

  if (editing) {
    return (
      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-2xl border border-line bg-surface p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="section-heading text-xl">
              {editing === "new" ? "New Product" : `Edit: ${(editing as ProductDTO).name}`}
            </h2>
            <p className="text-xs text-ink-muted">
              Cost price is internal-only and never exposed to storefront APIs.
            </p>
          </div>
          <Button type="button" variant="ghost" size="pill-sm" onClick={() => setEditing(null)}>
            Back to products
          </Button>
        </div>

        {/* Core Identity */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Product Name *</Label>
            <Input
              id="p-name"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (editing === "new") setSlug(slugify(e.target.value));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-slug">Slug *</Label>
            <Input id="p-slug" required value={slug} onChange={(e) => setSlug(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-cat">Category *</Label>
            <select
              id="p-cat"
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.parentId ? `↳ ${c.name}` : c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pricing & Margin */}
        <div className="rounded-2xl border border-line bg-ivory p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-charcoal">Pricing & Unit Economics (BDT ৳)</p>
            <div className="flex items-center gap-2 text-xs">
              <Badge variant={previewGrossProfit >= 0 ? "sage" : "destructive"}>
                Unit Gross Profit: ৳{previewGrossProfit.toLocaleString()} ({previewMargin}%)
              </Badge>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="p-cost">Cost Price (BDT ৳) *</Label>
              <Input
                id="p-cost"
                type="number"
                min={0}
                required
                value={costBdt}
                onChange={(e) => setCostBdt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-price">Selling Price (BDT ৳) *</Label>
              <Input
                id="p-price"
                type="number"
                min={0}
                required
                value={priceBdt}
                onChange={(e) => setPriceBdt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-compare">Regular / Compare-at Price (৳)</Label>
              <Input
                id="p-compare"
                type="number"
                min={0}
                value={compareBdt}
                onChange={(e) => setCompareBdt(e.target.value)}
                placeholder="Optional strikethrough"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-status">Publication Status</Label>
              <select
                id="p-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as "active" | "draft" | "archived")}
                className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
              >
                <option value="active">Published (Active)</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
        </div>

        {/* Merchandising Flags & Collections */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="p-badge">Badge</Label>
            <Input
              id="p-badge"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="New, Limited..."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-low">Low-Stock Alert</Label>
            <Input
              id="p-low"
              type="number"
              min={0}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2.5 self-end rounded-xl border border-line bg-ivory px-3.5 py-3 text-xs font-semibold">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
            />
            Featured Product
          </label>
          <label className="flex items-center gap-2.5 self-end rounded-xl border border-line bg-ivory px-3.5 py-3 text-xs font-semibold">
            <input
              type="checkbox"
              checked={isNewArrival}
              onChange={(e) => setIsNewArrival(e.target.checked)}
            />
            New Arrival
          </label>
          <label className="flex items-center gap-2.5 self-end rounded-xl border border-line bg-ivory px-3.5 py-3 text-xs font-semibold">
            <input
              type="checkbox"
              checked={isBestSeller}
              onChange={(e) => setIsBestSeller(e.target.checked)}
            />
            Best Seller
          </label>
        </div>

        {collections.length > 0 && (
          <div className="space-y-2">
            <Label>Collections</Label>
            <div className="flex flex-wrap gap-2">
              {collections.map((col) => {
                const active = selectedCollections.includes(col.slug);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => toggleCollection(col.slug)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-bottle bg-bottle text-white"
                        : "border-line-strong bg-surface text-charcoal hover:bg-sage/40"
                    }`}
                  >
                    {col.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Multiple Images */}
        <div className="space-y-3 rounded-2xl border border-line bg-ivory p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-charcoal">
              Product Images ({images.length})
            </p>
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              onClick={() => setImages([...images, ""])}
            >
              <Plus className="size-3.5" />
              Add Image
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {images.map((img, idx) => (
              <div key={idx} className="relative rounded-xl border border-line bg-surface p-3">
                <ImageUploaderField
                  label={idx === 0 ? "Primary Image (3:4)" : `Gallery Image #${idx + 1}`}
                  value={img}
                  onChange={(val) =>
                    setImages(images.map((item, i) => (i === idx ? val : item)))
                  }
                  aspect="portrait"
                />
                {images.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setImages(images.filter((_, i) => i !== idx))}
                    className="absolute top-2 right-2 text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Descriptions & Fabric/Care */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-short">Short Summary</Label>
            <Input
              id="p-short"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="One-line product highlight"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-sizeguide">Size Guide</Label>
            <select
              id="p-sizeguide"
              value={sizeGuideKey}
              onChange={(e) => setSizeGuideKey(e.target.value)}
              className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
            >
              <option value="tops">Tops (Shirts, Polos, Tees)</option>
              <option value="outerwear">Outerwear & Hoodies</option>
              <option value="bottoms">Bottoms & Trousers</option>
              <option value="standard">Standard Unisex</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-desc">Full Description *</Label>
          <Textarea
            id="p-desc"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="p-comp">Fabric Composition</Label>
            <Input
              id="p-comp"
              value={composition}
              onChange={(e) => setComposition(e.target.value)}
              placeholder="100% Combed Cotton, 360 GSM"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-fit">Fit</Label>
            <Input
              id="p-fit"
              value={fit}
              onChange={(e) => setFit(e.target.value)}
              placeholder="Relaxed Tailored Fit"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-care">Care (comma-separated)</Label>
            <Input
              id="p-care"
              value={careText}
              onChange={(e) => setCareText(e.target.value)}
              placeholder="Cold wash, Do not bleach"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-model">Model Info</Label>
            <Input
              id="p-model"
              value={modelInfo}
              onChange={(e) => setModelInfo(e.target.value)}
              placeholder="Model is 5'11 wearing M"
            />
          </div>
        </div>

        {/* Variants */}
        <div className="space-y-3 rounded-2xl border border-line bg-ivory p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-charcoal">
              Variants (SKU, Size, Color, Cost Override, Price Override & Stock)
            </p>
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              onClick={() =>
                setVariants([
                  ...variants,
                  {
                    ...EMPTY_VARIANT_ROW,
                    sku: `${(slug || "DKY").toUpperCase()}-${variants.length + 1}`,
                  },
                ])
              }
            >
              <Plus className="size-3.5" />
              Add Variant
            </Button>
          </div>

          <div className="space-y-2.5 overflow-x-auto">
            {variants.map((v, idx) => (
              <div
                key={idx}
                className="grid min-w-[680px] grid-cols-8 items-center gap-2"
              >
                <Input
                  placeholder="SKU *"
                  required
                  value={v.sku}
                  onChange={(e) =>
                    setVariants(
                      variants.map((row, i) => (i === idx ? { ...row, sku: e.target.value } : row))
                    )
                  }
                />
                <Input
                  placeholder="Size *"
                  required
                  value={v.size}
                  onChange={(e) =>
                    setVariants(
                      variants.map((row, i) => (i === idx ? { ...row, size: e.target.value } : row))
                    )
                  }
                />
                <Input
                  placeholder="Color *"
                  required
                  value={v.color}
                  onChange={(e) =>
                    setVariants(
                      variants.map((row, i) => (i === idx ? { ...row, color: e.target.value } : row))
                    )
                  }
                />
                <Input
                  placeholder="#006A4E"
                  required
                  value={v.colorHex}
                  onChange={(e) =>
                    setVariants(
                      variants.map((row, i) =>
                        i === idx ? { ...row, colorHex: e.target.value } : row
                      )
                    )
                  }
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="Cost ৳"
                  title="Optional variant cost price override (BDT)"
                  value={v.costBdt}
                  onChange={(e) =>
                    setVariants(
                      variants.map((row, i) =>
                        i === idx ? { ...row, costBdt: e.target.value } : row
                      )
                    )
                  }
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="Price ৳"
                  title="Optional variant selling price override (BDT)"
                  value={v.priceOverrideBdt}
                  onChange={(e) =>
                    setVariants(
                      variants.map((row, i) =>
                        i === idx ? { ...row, priceOverrideBdt: e.target.value } : row
                      )
                    )
                  }
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="Stock *"
                  required
                  value={v.stock}
                  onChange={(e) =>
                    setVariants(
                      variants.map((row, i) => (i === idx ? { ...row, stock: e.target.value } : row))
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={variants.length <= 1}
                  onClick={() => setVariants(variants.filter((_, i) => i !== idx))}
                  className="text-destructive"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Tags & Manual Related Products ("You May Also Like") */}
        <div className="space-y-4 rounded-2xl border border-line bg-ivory p-4">
          <div className="space-y-1.5">
            <Label htmlFor="p-tags">Style Tags (comma-separated, improves recommendations)</Label>
            <Input
              id="p-tags"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="e.g. linen, relaxed, summer, bottle-green"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="p-related-add">Manual &ldquo;You May Also Like&rdquo; Products (Optional)</Label>
            <select
              id="p-related-add"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id && !relatedProductIds.includes(id)) {
                  setRelatedProductIds([...relatedProductIds, id]);
                }
              }}
              className="flex h-10 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-xs"
            >
              <option value="">+ Add a recommended product...</option>
              {products
                .filter(
                  (p) =>
                    p.id !== (editing !== "new" ? editing?.id : "") &&
                    !relatedProductIds.includes(p.id)
                )
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.categoryName} · {formatMoney(p.priceMinor)})
                  </option>
                ))}
            </select>

            {relatedProductIds.length > 0 && (
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-xs">
                {relatedProductIds.map((rid, idx) => {
                  const found = products.find((p) => p.id === rid);
                  return (
                    <li key={rid} className="flex items-center justify-between px-3 py-2">
                      <span className="font-medium text-charcoal">
                        #{idx + 1} · {found?.name ?? rid}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...relatedProductIds];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            setRelatedProductIds(next);
                          }}
                        >
                          ↑
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === relatedProductIds.length - 1}
                          onClick={() => {
                            const next = [...relatedProductIds];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            setRelatedProductIds(next);
                          }}
                        >
                          ↓
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() =>
                            setRelatedProductIds(relatedProductIds.filter((x) => x !== rid))
                          }
                          className="text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* SEO Metadata */}
        <div className="grid gap-4 rounded-2xl border border-line bg-ivory p-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-seo-title">SEO Title</Label>
            <Input
              id="p-seo-title"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              placeholder="Optional search engine title"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-seo-desc">SEO Meta Description</Label>
            <Input
              id="p-seo-desc"
              value={seoDesc}
              onChange={(e) => setSeoDesc(e.target.value)}
              placeholder="Optional meta description (max 160 chars)"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-line pt-4">
          <Button type="button" variant="brand-outline" size="pill" onClick={() => setEditing(null)}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving} variant="brand" size="pill">
            {saving ? "Saving..." : "Save Product"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Catalog</p>
          <h1 className="section-heading text-3xl">Products ({products.length})</h1>
        </div>
        <Button type="button" variant="brand" size="pill" onClick={() => openEditor("new")}>
          <Plus className="size-4" />
          New Product
        </Button>
      </div>

      {/* Filters & Sort */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, slug, or SKU..."
            className="ps-10"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="h-11 rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-11 rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="active">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select
          aria-label="Sort products"
          value={sortBy}
          onChange={(e) =>
            setSortBy(
              e.target.value as "newest" | "name" | "price_asc" | "price_desc" | "stock_asc"
            )
          }
          className="h-11 rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
        >
          <option value="newest">Sort: Default</option>
          <option value="name">Name (A–Z)</option>
          <option value="price_asc">Price (Low–High)</option>
          <option value="price_desc">Price (High–Low)</option>
          <option value="stock_asc">Lowest Stock First</option>
        </select>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bottle/30 bg-sage/35 px-4 py-3 text-sm">
          <span className="font-semibold text-forest">
            {selectedIds.length} product(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="pill-sm"
              variant="brand"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus("active")}
            >
              Publish
            </Button>
            <Button
              type="button"
              size="pill-sm"
              variant="brand-outline"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus("draft")}
            >
              Set Draft
            </Button>
            <Button
              type="button"
              size="pill-sm"
              variant="brand-outline"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus("archived")}
            >
              Archive
            </Button>
            <Button
              type="button"
              size="pill-sm"
              variant="ghost"
              onClick={() => setSelectedIds([])}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Product Rows */}
      <div className="space-y-3">
        {pageItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center text-sm text-ink-muted">
            No products match your filters.
          </div>
        ) : (
          pageItems.map((p) => {
            const totalStock = p.variants.reduce((sum, v) => sum + v.stock, 0);
            const cost = p.costPriceMinor ?? 0;
            const margin =
              p.priceMinor > 0
                ? (((p.priceMinor - cost) / p.priceMinor) * 100).toFixed(0)
                : "0";
            const checked = selectedIds.includes(p.id);
            return (
              <div
                key={p.id}
                className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <input
                    type="checkbox"
                    aria-label={`Select ${p.name}`}
                    checked={checked}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked
                          ? [...prev, p.id]
                          : prev.filter((id) => id !== p.id)
                      )
                    }
                    className="size-4 accent-bottle"
                  />
                  <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-subtle">
                    {p.images[0]?.publicId && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={buildImageUrl(p.images[0].publicId, 160)}
                        alt={p.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-charcoal">{p.name}</p>
                      <Badge variant={p.status === "active" ? "default" : "sand"}>
                        {p.status}
                      </Badge>
                      {p.isFeatured && <Badge variant="sage">Featured</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {p.categoryName} · Sell {formatMoney(p.priceMinor)} · Cost{" "}
                      {formatMoney(cost)} ({margin}% GP) · {totalStock} in stock (
                      {p.variants.length} SKU{p.variants.length === 1 ? "" : "s"})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    title="Duplicate as draft"
                    onClick={() => handleDuplicate(p)}
                  >
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="brand-outline"
                    size="pill-sm"
                    onClick={() => openEditor(p)}
                  >
                    <Edit3 className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDeleteTarget(p)}
                    className="text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
          <span>
            Showing {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="size-3.5" />
              Prev
            </Button>
            <span className="font-semibold text-charcoal">
              {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete or archive product?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.name}&rdquo; will be soft-archived if referenced by historical
              orders, or permanently deleted if never ordered.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
