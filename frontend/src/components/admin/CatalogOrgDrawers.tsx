"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  EyeOff,
  Package,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DEKOY_EASE } from "@/lib/motionPresets";
import {
  buildDefaultSeo,
  getDescendantIds,
  isAutomaticCollection,
} from "@/lib/catalogOrgUtils";
import { formatMoney } from "@/lib/money";
import { cn, slugify } from "@/lib/utils";
import { CompactImageUploader } from "@/components/admin/CompactImageUploader";
import { LoadingButton } from "@/components/motion/LoadingButton";
import { LoadingSpinner } from "@/components/motion/LoadingSpinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CategoryDTO, CollectionDTO } from "@/types/storefront";

/* ---------- Responsive Slide-Over Drawer (Desktop 520px / Mobile Fullscreen Sheet) ---------- */
function ResponsiveFormDrawer({
  title,
  subtitle,
  isDirty,
  onClose,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  isDirty: boolean;
  onClose: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const attemptClose = () => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmDiscard) setConfirmDiscard(false);
        else if (isDirty) setConfirmDiscard(true);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmDiscard, isDirty, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-charcoal/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) attemptClose();
      }}
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { x: "100%", opacity: 0.96 }}
        animate={prefersReducedMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%", opacity: 0.96 }}
        transition={{ duration: prefersReducedMotion ? 0.12 : 0.26, ease: DEKOY_EASE }}
        className="flex h-[100dvh] w-full flex-col bg-ivory shadow-2xl sm:max-w-[520px]"
      >
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={attemptClose}
              aria-label="Back"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-charcoal hover:bg-subtle sm:hidden"
            >
              <ArrowLeft className="size-5" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-charcoal sm:text-lg">
                {title}
              </h2>
              {subtitle && (
                <p className="truncate text-xs text-ink-muted">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={attemptClose}
            aria-label="Close form"
            className="hidden size-11 shrink-0 items-center justify-center rounded-full text-charcoal hover:bg-subtle sm:flex"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Independent Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {children}
        </div>

        {/* Sticky Footer (Safe-Area Aware) */}
        <div className="shrink-0 border-t border-line bg-surface px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
          {footer}
        </div>
      </motion.div>

      {/* Unsaved Changes Confirmation */}
      {confirmDiscard && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/55 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="discard-title"
        >
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-2xl">
            <div>
              <h3 id="discard-title" className="text-base font-bold text-charcoal">
                Discard unsaved changes?
              </h3>
              <p className="mt-1 text-xs text-ink-muted">
                You have unsaved edits in this form. Leaving now will discard them.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmDiscard(false)}
              >
                Keep Editing
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
              >
                Discard
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- 1. Category Create / Edit Drawer ---------- */
export function CategoryFormDrawer({
  editing,
  presetParentId,
  allCategories,
  onClose,
  onSaved,
}: {
  editing: CategoryDTO | null;
  presetParentId?: string | null;
  allCategories: CategoryDTO[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const initialParent = editing ? (editing.parentId ?? "") : (presetParentId ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [parentId, setParentId] = useState(initialParent);
  const [image, setImage] = useState(editing?.image ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [isActive, setIsActive] = useState(editing ? editing.isActive !== false : true);
  const [isFeatured, setIsFeatured] = useState(Boolean(editing?.isFeatured));

  // Advanced Settings (collapsed by default)
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [slug, setSlug] = useState(editing?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(editing));
  const [seoTitle, setSeoTitle] = useState(editing?.seo?.title ?? "");
  const [seoDesc, setSeoDesc] = useState(editing?.seo?.description ?? "");
  const [sortOrder, setSortOrder] = useState(
    String(editing?.sortOrder ?? allCategories.length)
  );

  const [imgBusy, setImgBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Disallow selecting self or any descendant as parent to prevent circular hierarchy
  const blockedParentIds = useMemo(() => {
    if (!editing) return new Set<string>();
    const desc = getDescendantIds(allCategories, editing.id);
    desc.add(editing.id);
    return desc;
  }, [allCategories, editing]);

  const validParents = useMemo(
    () =>
      allCategories
        .filter((c) => !blockedParentIds.has(c.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allCategories, blockedParentIds]
  );

  const isDirty = useMemo(() => {
    if (!editing) {
      return Boolean(
        name.trim() ||
          image ||
          description.trim() ||
          parentId !== (presetParentId ?? "") ||
          seoTitle.trim() ||
          seoDesc.trim()
      );
    }
    return (
      name !== editing.name ||
      parentId !== (editing.parentId ?? "") ||
      image !== (editing.image ?? "") ||
      description !== (editing.description ?? "") ||
      isActive !== (editing.isActive !== false) ||
      isFeatured !== Boolean(editing.isFeatured) ||
      slug !== editing.slug ||
      seoTitle !== (editing.seo?.title ?? "") ||
      seoDesc !== (editing.seo?.description ?? "") ||
      sortOrder !== String(editing.sortOrder ?? 0)
    );
  }, [
    editing,
    name,
    parentId,
    presetParentId,
    image,
    description,
    isActive,
    isFeatured,
    slug,
    seoTitle,
    seoDesc,
    sortOrder,
  ]);

  const effectiveSlug = (slug.trim() || slugify(name)).toLowerCase();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || imgBusy) return;
    setError("");
    if (name.trim().length < 2) {
      setError("Category name must be at least 2 characters.");
      return;
    }
    if (!effectiveSlug || !/^[a-z0-9-]+$/.test(effectiveSlug)) {
      setError("URL slug can only contain lowercase letters, numbers, and hyphens.");
      setAdvancedOpen(true);
      return;
    }

    setSaving(true);
    try {
      const defaults = buildDefaultSeo(name, description, "category");
      const payload = {
        name: name.trim(),
        slug: effectiveSlug,
        parentId: parentId || null,
        image: image.trim(),
        description: description.trim(),
        isActive,
        isFeatured,
        sortOrder: Math.max(0, Math.floor(Number(sortOrder) || 0)),
        seo: {
          title: seoTitle.trim() || defaults.title,
          description: seoDesc.trim() || defaults.description,
        },
      };

      const res = await fetch(
        editing
          ? `/api/admin/categories/${encodeURIComponent(editing.id)}`
          : "/api/admin/categories",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not save category.");
        return;
      }

      toast.success(editing ? "Category updated." : "Category created.");
      await onSaved();
      onClose();
    } catch {
      setError("Network error while saving category.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveFormDrawer
      title={
        editing
          ? `Edit ${editing.name}`
          : presetParentId
            ? "Add Subcategory"
            : "Add Category"
      }
      subtitle="Changes appear on the storefront immediately after saving."
      isDirty={isDirty}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={onClose}
            className="h-11 px-5"
          >
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            form="dekoy-category-form"
            variant="admin"
            size="sm"
            disabled={imgBusy}
            isLoading={saving}
            loadingText="Saving..."
            className="h-11 flex-1 sm:flex-none sm:px-6"
          >
            {editing ? "Save Changes" : "Create Category"}
          </LoadingButton>
        </div>
      }
    >
      <form id="dekoy-category-form" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="cat-drawer-name">Category Name *</Label>
          <Input
            id="cat-drawer-name"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!editing && !slugTouched) {
                setSlug(slugify(e.target.value));
              }
            }}
            placeholder="e.g. Shirts, Casual Shirts, Hoodies"
          />
          <p className="text-[11px] text-ink-muted">
            Shown in navigation menus, filters, and category cards.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cat-drawer-parent">Parent Category (Optional)</Label>
          <select
            id="cat-drawer-parent"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            className="flex h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm text-charcoal"
          >
            <option value="">None (Top-level category)</option>
            {validParents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.parentId ? `↳ ${p.name}` : p.name}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-ink-muted">
            Choose a parent to create a subcategory (e.g. Shirts → Casual Shirts).
          </p>
        </div>

        <CompactImageUploader
          label="Cover Image"
          value={image}
          onChange={setImage}
          onBusyChange={setImgBusy}
          preset="category"
        />

        <div className="space-y-1.5">
          <Label htmlFor="cat-drawer-desc">Short Description (Optional)</Label>
          <Textarea
            id="cat-drawer-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief editorial line shown on the category card..."
          />
        </div>

        <div className="grid gap-3 rounded-xl border border-line bg-surface p-3.5 sm:grid-cols-2">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-charcoal">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="size-4 accent-bottle"
            />
            Visible on storefront
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-charcoal">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="size-4 accent-bottle"
            />
            Featured category
          </label>
        </div>

        {/* Collapsible Advanced Settings */}
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            aria-expanded={advancedOpen}
            className="flex min-h-[44px] w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-charcoal hover:bg-ivory/60"
          >
            <span>Advanced Settings (URL &amp; SEO)</span>
            <ChevronDown
              className={cn(
                "size-4 text-ink-muted transition-transform duration-200",
                advancedOpen && "rotate-180"
              )}
            />
          </button>

          {advancedOpen && (
            <div className="space-y-3.5 border-t border-line px-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="cat-drawer-slug">URL Slug</Label>
                <Input
                  id="cat-drawer-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                  }}
                  placeholder={slugify(name) || "category-url"}
                  className="font-mono text-xs"
                />
                {editing && slug !== editing.slug && (
                  <p className="text-[11px] font-medium text-amber-800">
                    Changing an existing slug updates linked products automatically, but older external links to /collections/{editing.slug} will no longer match.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cat-seo-title">SEO Title (Optional)</Label>
                <Input
                  id="cat-seo-title"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder={name ? `${name} — DEKOY` : "Auto-generated from name"}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cat-seo-desc">SEO Description (Optional)</Label>
                <Textarea
                  id="cat-seo-desc"
                  rows={2}
                  value={seoDesc}
                  onChange={(e) => setSeoDesc(e.target.value)}
                  placeholder="Auto-generated from description if left blank"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cat-sort">Display Order</Label>
                <Input
                  id="cat-sort"
                  type="number"
                  min={0}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-28"
                />
              </div>
            </div>
          )}
        </div>
      </form>
    </ResponsiveFormDrawer>
  );
}

/* ---------- 2. Collection Create / Edit Drawer ---------- */
export function CollectionFormDrawer({
  editing,
  totalCollections,
  onClose,
  onSaved,
  onOpenManageProducts,
}: {
  editing: CollectionDTO | null;
  totalCollections: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onOpenManageProducts?: (col: CollectionDTO) => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<"curated" | "editorial" | "seasonal" | "sale">(
    editing?.type ?? "curated"
  );
  const [coverImage, setCoverImage] = useState(editing?.coverImage ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [isActive, setIsActive] = useState(editing ? editing.isActive !== false : true);
  const [isFeatured, setIsFeatured] = useState(Boolean(editing?.isFeatured));

  // Collapsible Advanced Settings
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [slug, setSlug] = useState(editing?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(editing));
  const [eyebrow, setEyebrow] = useState(editing?.eyebrow ?? "");
  const [subtitle, setSubtitle] = useState(editing?.subtitle ?? "");
  const [seoTitle, setSeoTitle] = useState(editing?.seo?.title ?? "");
  const [seoDesc, setSeoDesc] = useState(editing?.seo?.description ?? "");
  const [sortOrder, setSortOrder] = useState(
    String(editing?.sortOrder ?? totalCollections)
  );

  const [imgBusy, setImgBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const effectiveSlug = (slug.trim() || slugify(name)).toLowerCase();
  const automatic = isAutomaticCollection({
    slug: effectiveSlug,
    type,
    isAutomatic: editing?.isAutomatic,
  });

  const isDirty = useMemo(() => {
    if (!editing) {
      return Boolean(
        name.trim() || coverImage || description.trim() || eyebrow.trim() || subtitle.trim()
      );
    }
    return (
      name !== editing.name ||
      type !== editing.type ||
      coverImage !== (editing.coverImage ?? "") ||
      description !== (editing.description ?? "") ||
      isActive !== (editing.isActive !== false) ||
      isFeatured !== Boolean(editing.isFeatured) ||
      slug !== editing.slug ||
      eyebrow !== (editing.eyebrow ?? "") ||
      subtitle !== (editing.subtitle ?? "") ||
      seoTitle !== (editing.seo?.title ?? "") ||
      seoDesc !== (editing.seo?.description ?? "") ||
      sortOrder !== String(editing.sortOrder ?? 0)
    );
  }, [
    editing,
    name,
    type,
    coverImage,
    description,
    isActive,
    isFeatured,
    slug,
    eyebrow,
    subtitle,
    seoTitle,
    seoDesc,
    sortOrder,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || imgBusy) return;
    setError("");
    if (name.trim().length < 2) {
      setError("Collection name must be at least 2 characters.");
      return;
    }
    if (!effectiveSlug || !/^[a-z0-9-]+$/.test(effectiveSlug)) {
      setError("URL slug can only contain lowercase letters, numbers, and hyphens.");
      setAdvancedOpen(true);
      return;
    }

    setSaving(true);
    try {
      const defaults = buildDefaultSeo(name, description, "collection");
      const payload = {
        name: name.trim(),
        slug: effectiveSlug,
        type,
        coverImage: coverImage.trim(),
        description: description.trim(),
        eyebrow: eyebrow.trim(),
        subtitle: subtitle.trim(),
        isActive,
        isFeatured,
        sortOrder: Math.max(0, Math.floor(Number(sortOrder) || 0)),
        seo: {
          title: seoTitle.trim() || defaults.title,
          description: seoDesc.trim() || defaults.description,
        },
      };

      const res = await fetch(
        editing
          ? `/api/admin/collections/${encodeURIComponent(editing.id)}`
          : "/api/admin/collections",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not save collection.");
        return;
      }

      toast.success(editing ? "Collection updated." : "Collection created.");
      await onSaved();
      onClose();
    } catch {
      setError("Network error while saving collection.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveFormDrawer
      title={editing ? `Edit ${editing.name}` : "Add Collection"}
      subtitle="Curate seasonal drops, editorial edits, or promotional collections."
      isDirty={isDirty}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={onClose}
            className="h-11 px-5"
          >
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            form="dekoy-collection-form"
            variant="admin"
            size="sm"
            disabled={imgBusy}
            isLoading={saving}
            loadingText="Saving..."
            className="h-11 flex-1 sm:flex-none sm:px-6"
          >
            {editing ? "Save Changes" : "Create Collection"}
          </LoadingButton>
        </div>
      }
    >
      <form id="dekoy-collection-form" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="col-drawer-name">Collection Name *</Label>
          <Input
            id="col-drawer-name"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!editing && !slugTouched) {
                setSlug(slugify(e.target.value));
              }
            }}
            placeholder="e.g. Winter Core, Festive Edit"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="col-drawer-type">Collection Type</Label>
          <select
            id="col-drawer-type"
            value={type}
            onChange={(e) =>
              setType(e.target.value as "curated" | "editorial" | "seasonal" | "sale")
            }
            className="flex h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm text-charcoal"
          >
            <option value="curated">Curated (Manual product selection)</option>
            <option value="seasonal">Seasonal Drop (Manual product selection)</option>
            <option value="editorial">Editorial (Manual product selection)</option>
            <option value="sale">Sale (Automatic discounted products)</option>
          </select>
        </div>

        {automatic ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-bottle/25 bg-sage/35 p-3.5 text-xs text-forest">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-bottle" />
            <div>
              <p className="font-semibold">Automatic Collection Rule</p>
              <p className="mt-0.5 text-ink-muted">
                Products are automatically included based on product status (New Arrival, Best Seller, or Sale discount).
              </p>
            </div>
          </div>
        ) : (
          editing &&
          onOpenManageProducts && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3.5">
              <div className="text-xs">
                <p className="font-semibold text-charcoal">Assigned Products</p>
                <p className="text-ink-muted">
                  {editing.productCount ?? 0} product(s) currently in this collection
                </p>
              </div>
              <Button
                type="button"
                variant="admin-outline"
                size="sm"
                onClick={() => onOpenManageProducts(editing)}
              >
                <Package className="size-3.5" />
                Manage Products
              </Button>
            </div>
          )
        )}

        <CompactImageUploader
          label="Cover Image"
          value={coverImage}
          onChange={setCoverImage}
          onBusyChange={setImgBusy}
          preset="collection"
        />

        <div className="space-y-1.5">
          <Label htmlFor="col-drawer-desc">Description (Optional)</Label>
          <Textarea
            id="col-drawer-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short summary shown on the collection landing banner..."
          />
        </div>

        <div className="grid gap-3 rounded-xl border border-line bg-surface p-3.5 sm:grid-cols-2">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-charcoal">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="size-4 accent-bottle"
            />
            Visible on storefront
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-charcoal">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="size-4 accent-bottle"
            />
            Featured collection
          </label>
        </div>

        {/* Collapsible Advanced & Editorial Settings */}
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            aria-expanded={advancedOpen}
            className="flex min-h-[44px] w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-charcoal hover:bg-ivory/60"
          >
            <span>Advanced Settings (Editorial, URL &amp; SEO)</span>
            <ChevronDown
              className={cn(
                "size-4 text-ink-muted transition-transform duration-200",
                advancedOpen && "rotate-180"
              )}
            />
          </button>

          {advancedOpen && (
            <div className="space-y-3.5 border-t border-line px-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="col-drawer-slug">URL Slug</Label>
                <Input
                  id="col-drawer-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                  }}
                  placeholder={slugify(name) || "collection-url"}
                  className="font-mono text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="col-eyebrow">Eyebrow (Optional)</Label>
                  <Input
                    id="col-eyebrow"
                    value={eyebrow}
                    onChange={(e) => setEyebrow(e.target.value)}
                    placeholder="e.g. Seasonal Drop"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="col-subtitle">Subtitle (Optional)</Label>
                  <Input
                    id="col-subtitle"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g. Heavyweight fleece staples"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="col-seo-title">SEO Title (Optional)</Label>
                <Input
                  id="col-seo-title"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder={name ? `${name} — DEKOY` : "Auto-generated"}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="col-seo-desc">SEO Description (Optional)</Label>
                <Textarea
                  id="col-seo-desc"
                  rows={2}
                  value={seoDesc}
                  onChange={(e) => setSeoDesc(e.target.value)}
                  placeholder="Auto-generated from description if left blank"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="col-sort">Display Order</Label>
                <Input
                  id="col-sort"
                  type="number"
                  min={0}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-28"
                />
              </div>
            </div>
          )}
        </div>
      </form>
    </ResponsiveFormDrawer>
  );
}

/* ---------- 3. Searchable Product Assignment Drawer for Collections ---------- */
interface AssignableProduct {
  id: string;
  name: string;
  slug: string;
  categoryName: string;
  priceMinor: number;
  status: string;
  image: string;
}

export function ManageCollectionProductsDrawer({
  collection,
  onClose,
  onSaved,
}: {
  collection: CollectionDTO;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<AssignableProduct[]>([]);
  const [initialIds, setInitialIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isAutomatic, setIsAutomatic] = useState(false);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/collections/${encodeURIComponent(collection.id)}/products`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const ids: string[] = data.assignedIds ?? [];
        setProducts(data.products ?? []);
        setInitialIds(ids);
        setSelectedIds(new Set(ids));
        setIsAutomatic(Boolean(data.isAutomatic));
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load products for this collection.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [collection.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
    );
  }, [products, search]);

  const isDirty = useMemo(() => {
    if (selectedIds.size !== initialIds.length) return true;
    return initialIds.some((id) => !selectedIds.has(id));
  }, [selectedIds, initialIds]);

  const toggleProduct = (id: string) => {
    if (isAutomatic) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSave = async () => {
    if (saving || isAutomatic) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/collections/${encodeURIComponent(collection.id)}/products`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productIds: Array.from(selectedIds) }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not update collection products.");
        return;
      }
      toast.success(`Updated products in ${collection.name} (${selectedIds.size} selected).`);
      await onSaved();
      onClose();
    } catch {
      toast.error("Network error while saving products.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveFormDrawer
      title={`Products in ${collection.name}`}
      subtitle={
        isAutomatic
          ? "Managed automatically by product rules"
          : `${selectedIds.size} product(s) assigned`
      }
      isDirty={!isAutomatic && isDirty}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-ink-muted">
            {selectedIds.size} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={onClose}
              className="h-11 px-4"
            >
              Close
            </Button>
            {!isAutomatic && (
              <LoadingButton
                type="button"
                variant="admin"
                size="sm"
                isLoading={saving}
                loadingText="Saving..."
                onClick={handleSave}
                className="h-11 px-5"
              >
                Save Products
              </LoadingButton>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {isAutomatic && (
          <div className="rounded-xl border border-bottle/25 bg-sage/35 p-3.5 text-xs text-forest">
            This collection populates automatically based on product flags (New Arrivals, Best Sellers, or Sale discounts).
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name or category..."
            className="h-11 pl-10"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-ink-muted gap-2">
            <LoadingSpinner size="sm" className="text-bottle" />
            Loading catalog products...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-surface p-8 text-center text-xs text-ink-muted">
            No matching products found.
          </div>
        ) : (
          <ul className="space-y-2">
            {filtered.map((p) => {
              const checked = selectedIds.has(p.id);
              return (
                <li key={p.id}>
                  <label
                    className={cn(
                      "flex min-h-[56px] items-center gap-3 rounded-xl border p-2.5 transition-colors",
                      isAutomatic ? "cursor-default opacity-85" : "cursor-pointer",
                      checked
                        ? "border-bottle bg-sage/30"
                        : "border-line bg-surface hover:border-line-strong"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isAutomatic}
                      onChange={() => toggleProduct(p.id)}
                      className="size-4 shrink-0 accent-bottle"
                    />
                    <div className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-subtle">
                      {p.image ? (
                        <Image
                          src={p.image}
                          alt={p.name}
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[9px] text-ink-muted">
                          DEKOY
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-charcoal">
                        {p.name}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {p.categoryName} · {formatMoney(p.priceMinor)}
                      </p>
                    </div>
                    {p.status !== "active" && (
                      <Badge variant="sand" className="text-[10px]">
                        {p.status}
                      </Badge>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ResponsiveFormDrawer>
  );
}

/* ---------- 4. Delete Protection & Reassignment Dialog ---------- */
export function DeleteProtectedDialog({
  target,
  allCategories,
  onClose,
  onHideInstead,
  onConfirmDelete,
}: {
  target: {
    kind: "category" | "collection";
    id: string;
    name: string;
    productCount: number;
    subcategoryCount: number;
    isActive: boolean;
  };
  allCategories: CategoryDTO[];
  onClose: () => void;
  onHideInstead: () => Promise<void>;
  onConfirmDelete: (reassignToCategoryId?: string) => Promise<void>;
}) {
  const [reassignId, setReassignId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const needsReassignment = target.kind === "category" && target.productCount > 0;
  const reassignOptions = useMemo(
    () =>
      allCategories
        .filter((c) => c.id !== target.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allCategories, target.id]
  );

  const handleHide = async () => {
    setSubmitting(true);
    try {
      await onHideInstead();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (needsReassignment && !reassignId) return;
    setSubmitting(true);
    try {
      await onConfirmDelete(needsReassignment ? reassignId : undefined);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/55 p-4 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="del-org-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertTriangle className="size-5" />
          </span>
          <div>
            <h3 id="del-org-title" className="text-base font-bold text-charcoal">
              Delete {target.kind === "category" ? "Category" : "Collection"} &ldquo;
              {target.name}&rdquo;?
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              Products will never be deleted. You can also hide this {target.kind} from the
              storefront instead.
            </p>
          </div>
        </div>

        {/* Impact Summary */}
        <div className="rounded-xl border border-line bg-ivory/70 p-3.5 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-ink-muted">Assigned products</span>
            <strong className="text-charcoal">{target.productCount}</strong>
          </div>
          {target.kind === "category" && (
            <div className="flex justify-between">
              <span className="text-ink-muted">Subcategories</span>
              <strong className="text-charcoal">{target.subcategoryCount}</strong>
            </div>
          )}
        </div>

        {target.kind === "category" && target.subcategoryCount > 0 && (
          <p className="text-xs text-ink-muted">
            Its {target.subcategoryCount} subcategory(ies) will be moved up cleanly so none are lost.
          </p>
        )}

        {needsReassignment && (
          <div className="space-y-1.5">
            <Label htmlFor="del-reassign">
              Reassign {target.productCount} product(s) to *
            </Label>
            <select
              id="del-reassign"
              value={reassignId}
              onChange={(e) => setReassignId(e.target.value)}
              className="flex h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm text-charcoal"
            >
              <option value="">Choose target category...</option>
              {reassignOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          {target.isActive ? (
            <Button
              type="button"
              variant="admin-outline"
              size="sm"
              disabled={submitting}
              onClick={handleHide}
              className="h-10"
            >
              <EyeOff className="size-3.5" />
              Hide Instead
            </Button>
          ) : (
            <span />
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={onClose}
              className="h-10"
            >
              Cancel
            </Button>
            <LoadingButton
              type="button"
              variant="destructive"
              size="sm"
              disabled={needsReassignment && !reassignId}
              isLoading={submitting}
              loadingText="Deleting..."
              onClick={handleDelete}
              className="h-10"
            >
              <Trash2 className="size-3.5" />
              Delete
            </LoadingButton>
          </div>
        </div>
      </div>
    </div>
  );
}
