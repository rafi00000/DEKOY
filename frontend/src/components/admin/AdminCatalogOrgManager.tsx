"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { slugify } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import type { CategoryDTO, CollectionDTO } from "@/types/storefront";

export function AdminCatalogOrgManager({
  initialCategories,
  initialCollections,
}: {
  initialCategories: CategoryDTO[];
  initialCollections: CollectionDTO[];
}) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [collections, setCollections] = useState(initialCollections);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: "category" | "collection";
    id: string;
    name: string;
  } | null>(null);

  // Category & Subcategory form state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [catImage, setCatImage] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catOrder, setCatOrder] = useState("0");
  const [catActive, setCatActive] = useState(true);
  const [catFeatured, setCatFeatured] = useState(false);
  const [catSeoTitle, setCatSeoTitle] = useState("");
  const [catSeoDesc, setCatSeoDesc] = useState("");

  // Collection form state
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [colName, setColName] = useState("");
  const [colSlug, setColSlug] = useState("");
  const [colEyebrow, setColEyebrow] = useState("");
  const [colSubtitle, setColSubtitle] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [colCover, setColCover] = useState("");
  const [colType, setColType] = useState<"curated" | "editorial" | "seasonal" | "sale">("curated");
  const [colOrder, setColOrder] = useState("0");
  const [colActive, setColActive] = useState(true);
  const [colFeatured, setColFeatured] = useState(false);
  const [colSeoTitle, setColSeoTitle] = useState("");
  const [colSeoDesc, setColSeoDesc] = useState("");

  const refresh = async () => {
    const [c1, c2] = await Promise.all([
      fetch("/api/admin/categories", { cache: "no-store" }),
      fetch("/api/admin/collections", { cache: "no-store" }),
    ]);
    if (c1.ok) setCategories(await c1.json());
    if (c2.ok) setCollections(await c2.json());
    router.refresh();
  };

  const resetCatForm = () => {
    setEditingCatId(null);
    setCatName("");
    setCatSlug("");
    setCatParentId("");
    setCatImage("");
    setCatDesc("");
    setCatOrder(String(categories.length));
    setCatActive(true);
    setCatFeatured(false);
    setCatSeoTitle("");
    setCatSeoDesc("");
  };

  const startEditCat = (cat: CategoryDTO) => {
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatSlug(cat.slug);
    setCatParentId(cat.parentId ?? "");
    setCatImage(cat.image ?? "");
    setCatDesc(cat.description ?? "");
    setCatOrder(String(cat.sortOrder ?? 0));
    setCatActive(cat.isActive !== false);
    setCatFeatured(Boolean(cat.isFeatured));
    setCatSeoTitle(cat.seo?.title ?? "");
    setCatSeoDesc(cat.seo?.description ?? "");
  };

  const submitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const payload = {
      name: catName.trim(),
      slug: (catSlug.trim() || slugify(catName)).toLowerCase(),
      parentId: catParentId || null,
      description: catDesc.trim(),
      image: catImage.trim(),
      sortOrder: Math.max(0, Math.floor(Number(catOrder) || 0)),
      isActive: catActive,
      isFeatured: catFeatured,
      seo: {
        title: catSeoTitle.trim(),
        description: catSeoDesc.trim(),
      },
    };

    const res = await fetch(
      editingCatId ? `/api/admin/categories/${editingCatId}` : "/api/admin/categories",
      {
        method: editingCatId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) return toast.error("Failed to save category");
    toast.success(editingCatId ? "Category updated" : "Category created");
    resetCatForm();
    await refresh();
  };

  const resetColForm = () => {
    setEditingColId(null);
    setColName("");
    setColSlug("");
    setColEyebrow("");
    setColSubtitle("");
    setColDesc("");
    setColCover("");
    setColType("curated");
    setColOrder(String(collections.length));
    setColActive(true);
    setColFeatured(false);
    setColSeoTitle("");
    setColSeoDesc("");
  };

  const startEditCol = (col: CollectionDTO) => {
    setEditingColId(col.id);
    setColName(col.name);
    setColSlug(col.slug);
    setColEyebrow(col.eyebrow ?? "");
    setColSubtitle(col.subtitle ?? "");
    setColDesc(col.description ?? "");
    setColCover(col.coverImage ?? "");
    setColType(col.type);
    setColOrder(String(col.sortOrder ?? 0));
    setColActive(col.isActive !== false);
    setColFeatured(Boolean(col.isFeatured));
    setColSeoTitle(col.seo?.title ?? "");
    setColSeoDesc(col.seo?.description ?? "");
  };

  const submitCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim()) return;
    const payload = {
      name: colName.trim(),
      slug: (colSlug.trim() || slugify(colName)).toLowerCase(),
      eyebrow: colEyebrow.trim(),
      subtitle: colSubtitle.trim(),
      description: colDesc.trim(),
      coverImage: colCover.trim(),
      type: colType,
      sortOrder: Math.max(0, Math.floor(Number(colOrder) || 0)),
      isActive: colActive,
      isFeatured: colFeatured,
      seo: {
        title: colSeoTitle.trim(),
        description: colSeoDesc.trim(),
      },
    };

    const res = await fetch(
      editingColId ? `/api/admin/collections/${editingColId}` : "/api/admin/collections",
      {
        method: editingColId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) return toast.error("Failed to save collection");
    toast.success(editingColId ? "Collection updated" : "Collection created");
    resetColForm();
    await refresh();
  };

  const executeDelete = async () => {
    if (!confirmDelete) return;
    const endpoint =
      confirmDelete.kind === "category"
        ? `/api/admin/categories/${confirmDelete.id}`
        : `/api/admin/collections/${confirmDelete.id}`;
    const res = await fetch(endpoint, { method: "DELETE" });
    setConfirmDelete(null);
    if (!res.ok) return toast.error(`Failed to delete ${confirmDelete.kind}`);
    toast.success(`${confirmDelete.kind === "category" ? "Category" : "Collection"} removed`);
    if (confirmDelete.kind === "category" && editingCatId === confirmDelete.id) resetCatForm();
    if (confirmDelete.kind === "collection" && editingColId === confirmDelete.id) resetColForm();
    await refresh();
  };

  const parentMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow eyebrow-tick mb-1.5">Merchandising</p>
        <h1 className="section-heading text-3xl">Categories, Subcategories & Collections</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Changes revalidate and reflect live on the storefront without redeployment.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Categories & Subcategories */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <h2 className="section-heading text-xl">Categories ({categories.length})</h2>
            {editingCatId && (
              <button
                type="button"
                onClick={resetCatForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-charcoal"
              >
                <X className="size-3.5" />
                Cancel edit
              </button>
            )}
          </div>

          <form onSubmit={submitCategory} className="space-y-3 rounded-xl bg-ivory p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cat-name">Category Name *</Label>
                <Input
                  id="cat-name"
                  value={catName}
                  onChange={(e) => {
                    setCatName(e.target.value);
                    if (!editingCatId) setCatSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. Outerwear"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-slug">Slug *</Label>
                <Input
                  id="cat-slug"
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder="outerwear"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-parent">Parent Category (for Subcategory)</Label>
                <select
                  id="cat-parent"
                  value={catParentId}
                  onChange={(e) => setCatParentId(e.target.value)}
                  className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="">None (Top-Level Category)</option>
                  {categories
                    .filter((c) => c.id !== editingCatId && !c.parentId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-order">Display Order</Label>
                <Input
                  id="cat-order"
                  type="number"
                  min={0}
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-img">Cover Image URL / Public ID</Label>
                <Input
                  id="cat-img"
                  value={catImage}
                  onChange={(e) => setCatImage(e.target.value)}
                  placeholder="https://... or dekoy/..."
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-desc">Description</Label>
                <Input
                  id="cat-desc"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Short subtitle"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-seo-t">SEO Title</Label>
                <Input
                  id="cat-seo-t"
                  value={catSeoTitle}
                  onChange={(e) => setCatSeoTitle(e.target.value)}
                  placeholder="Optional SEO title"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-seo-d">SEO Description</Label>
                <Input
                  id="cat-seo-d"
                  value={catSeoDesc}
                  onChange={(e) => setCatSeoDesc(e.target.value)}
                  placeholder="Optional meta description"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-charcoal">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                />
                Visible on storefront
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={catFeatured}
                  onChange={(e) => setCatFeatured(e.target.checked)}
                />
                Featured category
              </label>
            </div>

            <Button type="submit" variant="brand" size="pill-sm">
              <Plus className="size-3.5" />
              {editingCatId ? "Update Category" : "Add Category"}
            </Button>
          </form>

          <ul className="divide-y divide-line">
            {categories.map((cat) => (
              <li key={cat.id} className="flex items-center justify-between py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-charcoal">
                      {cat.parentId ? `↳ ${cat.name}` : cat.name}
                    </p>
                    {cat.parentId && parentMap.get(cat.parentId) && (
                      <Badge variant="sand">in {parentMap.get(cat.parentId)}</Badge>
                    )}
                    {cat.isFeatured && <Badge variant="sage">Featured</Badge>}
                    {cat.isActive === false && <Badge variant="destructive">Hidden</Badge>}
                  </div>
                  <p className="text-xs text-ink-muted">
                    /{cat.slug} · Order #{cat.sortOrder}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit ${cat.name}`}
                    onClick={() => startEditCat(cat)}
                  >
                    <Edit3 className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${cat.name}`}
                    onClick={() =>
                      setConfirmDelete({ kind: "category", id: cat.id, name: cat.name })
                    }
                    className="text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Collections */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <h2 className="section-heading text-xl">Collections ({collections.length})</h2>
            {editingColId && (
              <button
                type="button"
                onClick={resetColForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-charcoal"
              >
                <X className="size-3.5" />
                Cancel edit
              </button>
            )}
          </div>

          <form onSubmit={submitCollection} className="space-y-3 rounded-xl bg-ivory p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="col-name">Collection Name *</Label>
                <Input
                  id="col-name"
                  value={colName}
                  onChange={(e) => {
                    setColName(e.target.value);
                    if (!editingColId) setColSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. Winter Knit Edit"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-slug">Slug *</Label>
                <Input
                  id="col-slug"
                  value={colSlug}
                  onChange={(e) => setColSlug(e.target.value)}
                  placeholder="winter-knit-edit"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-type">Type</Label>
                <select
                  id="col-type"
                  value={colType}
                  onChange={(e) =>
                    setColType(e.target.value as "curated" | "editorial" | "seasonal" | "sale")
                  }
                  className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="curated">Curated</option>
                  <option value="editorial">Editorial</option>
                  <option value="seasonal">Seasonal</option>
                  <option value="sale">Sale</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-order">Display Order</Label>
                <Input
                  id="col-order"
                  type="number"
                  min={0}
                  value={colOrder}
                  onChange={(e) => setColOrder(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-eyebrow">Eyebrow</Label>
                <Input
                  id="col-eyebrow"
                  value={colEyebrow}
                  onChange={(e) => setColEyebrow(e.target.value)}
                  placeholder="Seasonal Capsule"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-sub">Subtitle</Label>
                <Input
                  id="col-sub"
                  value={colSubtitle}
                  onChange={(e) => setColSubtitle(e.target.value)}
                  placeholder="Short editorial line"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-cover">Cover Image URL / Public ID</Label>
                <Input
                  id="col-cover"
                  value={colCover}
                  onChange={(e) => setColCover(e.target.value)}
                  placeholder="https://... or dekoy/..."
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-desc">Description</Label>
                <Input
                  id="col-desc"
                  value={colDesc}
                  onChange={(e) => setColDesc(e.target.value)}
                  placeholder="Collection details"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-seo-t">SEO Title</Label>
                <Input
                  id="col-seo-t"
                  value={colSeoTitle}
                  onChange={(e) => setColSeoTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="col-seo-d">SEO Description</Label>
                <Input
                  id="col-seo-d"
                  value={colSeoDesc}
                  onChange={(e) => setColSeoDesc(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-charcoal">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={colActive}
                  onChange={(e) => setColActive(e.target.checked)}
                />
                Visible on storefront
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={colFeatured}
                  onChange={(e) => setColFeatured(e.target.checked)}
                />
                Featured collection
              </label>
            </div>

            <Button type="submit" variant="brand" size="pill-sm">
              <Plus className="size-3.5" />
              {editingColId ? "Update Collection" : "Add Collection"}
            </Button>
          </form>

          <ul className="divide-y divide-line">
            {collections.map((col) => (
              <li key={col.id} className="flex items-center justify-between py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-charcoal">{col.name}</p>
                    <Badge variant="sage">{col.type}</Badge>
                    {col.isFeatured && <Badge variant="default">Featured</Badge>}
                    {col.isActive === false && <Badge variant="destructive">Hidden</Badge>}
                  </div>
                  <p className="text-xs text-ink-muted">
                    /{col.slug} · Order #{col.sortOrder ?? 0}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit ${col.name}`}
                    onClick={() => startEditCol(col)}
                  >
                    <Edit3 className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${col.name}`}
                    onClick={() =>
                      setConfirmDelete({ kind: "collection", id: col.id, name: col.name })
                    }
                    className="text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <AlertDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {confirmDelete?.kind}?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove &ldquo;{confirmDelete?.name}&rdquo;?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={executeDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
