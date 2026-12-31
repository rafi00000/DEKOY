"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  FolderTree,
  GripVertical,
  Layers,
  MoreVertical,
  Package,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildCategoryTree,
  isAutomaticCollection,
  reorderSiblingIds,
  type CategoryTreeNode,
} from "@/lib/catalogOrgUtils";
import { cn } from "@/lib/utils";
import {
  CategoryFormDrawer,
  CollectionFormDrawer,
  DeleteProtectedDialog,
  ManageCollectionProductsDrawer,
} from "@/components/admin/CatalogOrgDrawers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CategoryDTO, CollectionDTO } from "@/types/storefront";

/* ---------- Accessible Click-Outside Overflow Menu ---------- */
function RowActionsMenu({
  label,
  items,
}: {
  label: string;
  items: Array<{
    key: string;
    label: string;
    icon: React.ReactNode;
    href?: string;
    external?: boolean;
    danger?: boolean;
    disabled?: boolean;
    onClick?: () => void;
  }>;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-lg border border-transparent text-charcoal transition-colors hover:border-line hover:bg-ivory"
      >
        <MoreVertical className="size-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-52 rounded-xl border border-line bg-surface p-1.5 shadow-xl"
        >
          {items.map((item) => {
            const baseCls = cn(
              "flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors",
              item.disabled && "pointer-events-none opacity-40",
              item.danger
                ? "text-destructive hover:bg-destructive/10"
                : "text-charcoal hover:bg-ivory"
            );

            if (item.href) {
              return (
                <Link
                  key={item.key}
                  role="menuitem"
                  href={item.href}
                  target={item.external ? "_blank" : undefined}
                  rel={item.external ? "noreferrer" : undefined}
                  onClick={() => setOpen(false)}
                  className={baseCls}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              );
            }

            return (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
                className={baseCls}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Sortable Category Row (Desktop Row + Mobile Compact Card) ---------- */
function SortableCategoryItem({
  node,
  siblingIndex,
  siblingCount,
  isExpanded,
  canDrag,
  onToggleExpand,
  onEdit,
  onAddSubcategory,
  onToggleVisible,
  onToggleFeatured,
  onMove,
  onDelete,
  children,
}: {
  node: CategoryTreeNode;
  siblingIndex: number;
  siblingCount: number;
  isExpanded: boolean;
  canDrag: boolean;
  onToggleExpand: () => void;
  onEdit: () => void;
  onAddSubcategory: () => void;
  onToggleVisible: () => void;
  onToggleFeatured: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
  children?: React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: node.id, disabled: !canDrag });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const hasChildren = node.children.length > 0;
  const isVisible = node.isActive !== false;
  const productCount = node.productCount ?? 0;
  const subCount = node.children.length || node.subcategoryCount || 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(isDragging && "z-20 opacity-85")}
    >
      <div
        className={cn(
          "flex items-center gap-2.5 rounded-xl border bg-surface px-3 py-2.5 transition-colors sm:gap-3 sm:px-4",
          node.depth > 0 ? "border-line/80 bg-ivory/45" : "border-line hover:border-line-strong"
        )}
      >
        {/* Drag handle (hidden when search/filter is active so order isn't misleading) */}
        {canDrag && (
          <button
            type="button"
            aria-label={`Drag to reorder ${node.name}`}
            {...attributes}
            {...listeners}
            className="hidden size-9 shrink-0 cursor-grab items-center justify-center rounded-lg text-ink-muted hover:bg-ivory hover:text-charcoal active:cursor-grabbing sm:flex"
          >
            <GripVertical className="size-4" />
          </button>
        )}

        {/* Touch-friendly Expand / Collapse toggle for parent categories */}
        {hasChildren ? (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
            aria-expanded={isExpanded}
            className="flex size-10 shrink-0 items-center justify-center rounded-lg text-charcoal hover:bg-sage/45"
          >
            <ChevronRight
              className={cn(
                "size-4 transition-transform duration-200",
                isExpanded && "rotate-90"
              )}
            />
          </button>
        ) : (
          <span className="hidden w-10 shrink-0 sm:block" aria-hidden="true" />
        )}

        {/* Cover Thumbnail */}
        <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border border-line bg-subtle">
          {node.image ? (
            <Image
              src={node.image}
              alt={node.imageAlt || node.name}
              fill
              sizes="48px"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-[10px] font-semibold text-ink-muted">
              {node.name.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        {/* Core Info */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onEdit}
              className="truncate text-left text-sm font-semibold text-charcoal hover:text-bottle"
            >
              {node.name}
            </button>
            {node.isFeatured && (
              <Badge variant="sage" className="text-[10px]">
                Featured
              </Badge>
            )}
            {!isVisible && (
              <Badge variant="sand" className="text-[10px]">
                Hidden
              </Badge>
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-muted">
            <span>
              {productCount} {productCount === 1 ? "product" : "products"}
            </span>
            {subCount > 0 && (
              <span>
                · {subCount} {subCount === 1 ? "subcategory" : "subcategories"}
              </span>
            )}
            <span className="hidden sm:inline">
              · {isVisible ? "Visible" : "Hidden on storefront"}
            </span>
          </p>
        </div>

        {/* Quick Edit (desktop) + Overflow Actions Menu (always accessible) */}
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="admin-outline"
            size="sm"
            onClick={onEdit}
            className="hidden h-9 sm:inline-flex"
          >
            Edit
          </Button>
          <RowActionsMenu
            label={`Actions for ${node.name}`}
            items={[
              {
                key: "edit",
                label: "Edit Category",
                icon: <Edit3 className="size-3.5" />,
                onClick: onEdit,
              },
              {
                key: "add-sub",
                label: "Add Subcategory",
                icon: <FolderPlus className="size-3.5" />,
                onClick: onAddSubcategory,
              },
              {
                key: "view-products",
                label: "View Products",
                icon: <ExternalLink className="size-3.5" />,
                href: `/collections/${node.slug}`,
                external: true,
              },
              {
                key: "visibility",
                label: isVisible ? "Hide on Storefront" : "Show on Storefront",
                icon: isVisible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />,
                onClick: onToggleVisible,
              },
              {
                key: "featured",
                label: node.isFeatured ? "Remove Featured" : "Set as Featured",
                icon: <Star className="size-3.5" />,
                onClick: onToggleFeatured,
              },
              {
                key: "up",
                label: "Move Up",
                icon: <ArrowUp className="size-3.5" />,
                disabled: !canDrag || siblingIndex === 0,
                onClick: () => onMove(-1),
              },
              {
                key: "down",
                label: "Move Down",
                icon: <ArrowDown className="size-3.5" />,
                disabled: !canDrag || siblingIndex >= siblingCount - 1,
                onClick: () => onMove(1),
              },
              {
                key: "delete",
                label: "Delete Category",
                icon: <Trash2 className="size-3.5" />,
                danger: true,
                onClick: onDelete,
              },
            ]}
          />
        </div>
      </div>

      {/* Expandable Nested Subcategories */}
      {hasChildren && isExpanded && (
        <div className="mt-2 ml-4 space-y-2 border-l-2 border-sage pl-3 sm:ml-8 sm:pl-4">
          {children}
        </div>
      )}
    </div>
  );
}

/* ---------- Sortable Collection Row ---------- */
function SortableCollectionItem({
  col,
  index,
  total,
  canDrag,
  onEdit,
  onManageProducts,
  onToggleVisible,
  onToggleFeatured,
  onMove,
  onDelete,
}: {
  col: CollectionDTO;
  index: number;
  total: number;
  canDrag: boolean;
  onEdit: () => void;
  onManageProducts: () => void;
  onToggleVisible: () => void;
  onToggleFeatured: () => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: col.id, disabled: !canDrag });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isVisible = col.isActive !== false;
  const automatic = isAutomaticCollection(col);
  const productCount = col.productCount ?? 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 transition-colors hover:border-line-strong sm:gap-3 sm:px-4",
        isDragging && "z-20 opacity-85"
      )}
    >
      {canDrag && (
        <button
          type="button"
          aria-label={`Drag to reorder ${col.name}`}
          {...attributes}
          {...listeners}
          className="hidden size-9 shrink-0 cursor-grab items-center justify-center rounded-lg text-ink-muted hover:bg-ivory hover:text-charcoal active:cursor-grabbing sm:flex"
        >
          <GripVertical className="size-4" />
        </button>
      )}

      {/* Cover Thumbnail */}
      <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border border-line bg-subtle">
        {col.coverImage ? (
          <Image
            src={col.coverImage}
            alt={col.name}
            fill
            sizes="48px"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[10px] font-semibold text-ink-muted">
            {col.name.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onEdit}
            className="truncate text-left text-sm font-semibold text-charcoal hover:text-bottle"
          >
            {col.name}
          </button>
          <Badge variant="outline" className="text-[10px] capitalize">
            {col.type}
          </Badge>
          {automatic && (
            <Badge variant="sage" className="gap-1 text-[10px]">
              <Sparkles className="size-2.5" />
              Auto
            </Badge>
          )}
          {col.isFeatured && (
            <Badge variant="default" className="text-[10px]">
              Featured
            </Badge>
          )}
          {!isVisible && (
            <Badge variant="sand" className="text-[10px]">
              Hidden
            </Badge>
          )}
        </div>
        <p className="mt-0.5 text-xs text-ink-muted">
          {productCount} {productCount === 1 ? "product" : "products"} ·{" "}
          {isVisible ? "Visible on storefront" : "Hidden"}
        </p>
      </div>

      {/* Quick Actions + Overflow Menu */}
      <div className="flex shrink-0 items-center gap-1.5">
        {!automatic && (
          <Button
            type="button"
            variant="admin-outline"
            size="sm"
            onClick={onManageProducts}
            className="hidden h-9 md:inline-flex"
          >
            <Package className="size-3.5" />
            Products
          </Button>
        )}
        <Button
          type="button"
          variant="admin-outline"
          size="sm"
          onClick={onEdit}
          className="hidden h-9 sm:inline-flex"
        >
          Edit
        </Button>
        <RowActionsMenu
          label={`Actions for ${col.name}`}
          items={[
            {
              key: "edit",
              label: "Edit Collection",
              icon: <Edit3 className="size-3.5" />,
              onClick: onEdit,
            },
            ...(!automatic
              ? [
                  {
                    key: "products",
                    label: "Manage Products",
                    icon: <Package className="size-3.5" />,
                    onClick: onManageProducts,
                  },
                ]
              : []),
            {
              key: "view",
              label: "View Collection",
              icon: <ExternalLink className="size-3.5" />,
              href: `/collections/${col.slug}`,
              external: true,
            },
            {
              key: "visibility",
              label: isVisible ? "Hide on Storefront" : "Show on Storefront",
              icon: isVisible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />,
              onClick: onToggleVisible,
            },
            {
              key: "featured",
              label: col.isFeatured ? "Remove Featured" : "Set as Featured",
              icon: <Star className="size-3.5" />,
              onClick: onToggleFeatured,
            },
            {
              key: "up",
              label: "Move Up",
              icon: <ArrowUp className="size-3.5" />,
              disabled: !canDrag || index === 0,
              onClick: () => onMove(-1),
            },
            {
              key: "down",
              label: "Move Down",
              icon: <ArrowDown className="size-3.5" />,
              disabled: !canDrag || index >= total - 1,
              onClick: () => onMove(1),
            },
            {
              key: "delete",
              label: "Delete Collection",
              icon: <Trash2 className="size-3.5" />,
              danger: true,
              onClick: onDelete,
            },
          ]}
        />
      </div>
    </div>
  );
}

/* ---------- Main List-First Categories & Collections Manager ---------- */
export function AdminCatalogOrgManager({
  initialCategories,
  initialCollections,
}: {
  initialCategories: CategoryDTO[];
  initialCollections: CollectionDTO[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"categories" | "collections">("categories");
  const [categories, setCategories] = useState<CategoryDTO[]>(initialCategories);
  const [collections, setCollections] = useState<CollectionDTO[]>(initialCollections);

  // Per-tab Search & Filters
  const [catSearch, setCatSearch] = useState("");
  const [catVisFilter, setCatVisFilter] = useState<"all" | "visible" | "hidden">("all");
  const [catFeatFilter, setCatFeatFilter] = useState<"all" | "featured">("all");

  const [colSearch, setColSearch] = useState("");
  const [colVisFilter, setColVisFilter] = useState<"all" | "visible" | "hidden">("all");
  const [colFeatFilter, setColFeatFilter] = useState<"all" | "featured">("all");

  // Expanded parent categories (default: all parents with children start expanded for clarity)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const parentIds = new Set<string>();
    initialCategories.forEach((c) => {
      if (c.parentId) parentIds.add(c.parentId);
    });
    return parentIds;
  });

  // Drawers & Dialogs
  const [catDrawer, setCatDrawer] = useState<{
    editing: CategoryDTO | null;
    presetParentId?: string | null;
  } | null>(null);
  const [colDrawer, setColDrawer] = useState<{ editing: CollectionDTO | null } | null>(
    null
  );
  const [manageProductsCol, setManageProductsCol] = useState<CollectionDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "category" | "collection";
    id: string;
    name: string;
    productCount: number;
    subcategoryCount: number;
    isActive: boolean;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const refresh = async () => {
    const [c1, c2] = await Promise.all([
      fetch("/api/admin/categories", { cache: "no-store" }),
      fetch("/api/admin/collections", { cache: "no-store" }),
    ]);
    if (c1.ok) setCategories(await c1.json());
    if (c2.ok) setCollections(await c2.json());
    router.refresh();
  };

  // Category tree & filtering
  const categoryTree = useMemo(() => buildCategoryTree(categories), [categories]);
  const isCatFiltered = Boolean(
    catSearch.trim() || catVisFilter !== "all" || catFeatFilter !== "all"
  );

  const filteredCategoryTree = useMemo(() => {
    if (!isCatFiltered) return categoryTree;
    const q = catSearch.trim().toLowerCase();

    const matchesNode = (n: CategoryTreeNode): boolean => {
      if (catVisFilter === "visible" && n.isActive === false) return false;
      if (catVisFilter === "hidden" && n.isActive !== false) return false;
      if (catFeatFilter === "featured" && !n.isFeatured) return false;
      if (q && !n.name.toLowerCase().includes(q) && !n.slug.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    };

    const filterTree = (nodes: CategoryTreeNode[]): CategoryTreeNode[] => {
      const out: CategoryTreeNode[] = [];
      for (const node of nodes) {
        const filteredChildren = filterTree(node.children);
        if (matchesNode(node) || filteredChildren.length > 0) {
          out.push({ ...node, children: filteredChildren });
        }
      }
      return out;
    };

    return filterTree(categoryTree);
  }, [categoryTree, isCatFiltered, catSearch, catVisFilter, catFeatFilter]);

  // Collections list & filtering
  const sortedCollections = useMemo(
    () =>
      [...collections].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name)
      ),
    [collections]
  );
  const isColFiltered = Boolean(
    colSearch.trim() || colVisFilter !== "all" || colFeatFilter !== "all"
  );

  const filteredCollections = useMemo(() => {
    const q = colSearch.trim().toLowerCase();
    return sortedCollections.filter((c) => {
      if (colVisFilter === "visible" && c.isActive === false) return false;
      if (colVisFilter === "hidden" && c.isActive !== false) return false;
      if (colFeatFilter === "featured" && !c.isFeatured) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.slug.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sortedCollections, colSearch, colVisFilter, colFeatFilter]);

  // Quick toggles (Visibility & Featured)
  const patchCategoryQuick = async (
    cat: CategoryDTO,
    patch: Partial<CategoryDTO>,
    msg: string
  ) => {
    const res = await fetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      toast.error("Could not update category.");
      return;
    }
    toast.success(msg);
    await refresh();
  };

  const patchCollectionQuick = async (
    col: CollectionDTO,
    patch: Partial<CollectionDTO>,
    msg: string
  ) => {
    const res = await fetch(`/api/admin/collections/${encodeURIComponent(col.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      toast.error("Could not update collection.");
      return;
    }
    toast.success(msg);
    await refresh();
  };

  // Persist sibling category reorder cleanly (never changes parentId!)
  const persistCategorySiblingOrder = async (siblingIds: string[]) => {
    const orderMap = new Map(siblingIds.map((id, idx) => [id, idx]));
    setCategories((prev) =>
      prev.map((c) => (orderMap.has(c.id) ? { ...c, sortOrder: orderMap.get(c.id)! } : c))
    );
    const res = await fetch("/api/admin/categories/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: siblingIds }),
    });
    if (!res.ok) {
      toast.error("Could not save category order.");
      await refresh();
      return;
    }
    toast.success("Category order updated.");
    router.refresh();
  };

  const handleCategoryDragEnd = (siblings: CategoryTreeNode[]) => (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = siblings.map((s) => s.id);
    const nextIds = reorderSiblingIds(ids, String(active.id), String(over.id));
    if (nextIds !== ids) void persistCategorySiblingOrder(nextIds);
  };

  const moveCategorySibling = (siblings: CategoryTreeNode[], index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;
    const ids = siblings.map((s) => s.id);
    const nextIds = reorderSiblingIds(ids, ids[index], ids[targetIdx]);
    void persistCategorySiblingOrder(nextIds);
  };

  // Persist collection reorder cleanly
  const persistCollectionOrder = async (orderedIds: string[]) => {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
    setCollections((prev) =>
      prev.map((c) => (orderMap.has(c.id) ? { ...c, sortOrder: orderMap.get(c.id)! } : c))
    );
    const res = await fetch("/api/admin/collections/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds }),
    });
    if (!res.ok) {
      toast.error("Could not save collection order.");
      await refresh();
      return;
    }
    toast.success("Collection order updated.");
    router.refresh();
  };

  const handleCollectionDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = sortedCollections.map((c) => c.id);
    const nextIds = reorderSiblingIds(ids, String(active.id), String(over.id));
    if (nextIds !== ids) void persistCollectionOrder(nextIds);
  };

  const moveCollection = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= sortedCollections.length) return;
    const ids = sortedCollections.map((c) => c.id);
    const nextIds = reorderSiblingIds(ids, ids[index], ids[targetIdx]);
    void persistCollectionOrder(nextIds);
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Recursive render of sibling groups with independent DnD contexts so parent-child can NEVER cross!
  const renderCategorySiblings = (nodes: CategoryTreeNode[]) => {
    const canDrag = !isCatFiltered && nodes.length > 1;
    const content = (
      <div className="space-y-2">
        {nodes.map((node, idx) => {
          const expanded = isCatFiltered || expandedIds.has(node.id);
          return (
            <SortableCategoryItem
              key={node.id}
              node={node}
              siblingIndex={idx}
              siblingCount={nodes.length}
              isExpanded={expanded}
              canDrag={canDrag}
              onToggleExpand={() => toggleExpanded(node.id)}
              onEdit={() => setCatDrawer({ editing: node })}
              onAddSubcategory={() => {
                setExpandedIds((prev) => new Set(prev).add(node.id));
                setCatDrawer({ editing: null, presetParentId: node.id });
              }}
              onToggleVisible={() =>
                void patchCategoryQuick(
                  node,
                  { isActive: node.isActive === false },
                  node.isActive === false
                    ? `${node.name} is now visible on storefront.`
                    : `${node.name} hidden from storefront.`
                )
              }
              onToggleFeatured={() =>
                void patchCategoryQuick(
                  node,
                  { isFeatured: !node.isFeatured },
                  node.isFeatured
                    ? `Removed featured status from ${node.name}.`
                    : `${node.name} marked as featured.`
                )
              }
              onMove={(delta) => moveCategorySibling(nodes, idx, delta)}
              onDelete={() =>
                setDeleteTarget({
                  kind: "category",
                  id: node.id,
                  name: node.name,
                  productCount: node.productCount ?? 0,
                  subcategoryCount: node.children.length || node.subcategoryCount || 0,
                  isActive: node.isActive !== false,
                })
              }
            >
              {node.children.length > 0 && renderCategorySiblings(node.children)}
            </SortableCategoryItem>
          );
        })}
      </div>
    );

    if (!canDrag) return content;

    return (
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleCategoryDragEnd(nodes)}
      >
        <SortableContext
          items={nodes.map((n) => n.id)}
          strategy={verticalListSortingStrategy}
        >
          {content}
        </SortableContext>
      </DndContext>
    );
  };

  return (
    <div className="space-y-6">
      {/* Simple Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1">Catalog</p>
          <h1 className="section-heading text-2xl sm:text-3xl">
            Categories &amp; Collections
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Organize and manage your store catalog.
          </p>
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-charcoal">
          <span>{categories.length} Categories</span>
          <span className="text-line-strong">·</span>
          <span>{collections.length} Collections</span>
        </div>
      </div>

      {/* Two Clean Tabs */}
      <div
        role="tablist"
        aria-label="Catalog organization tabs"
        className="flex gap-1.5 border-b border-line"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "categories"}
          onClick={() => setActiveTab("categories")}
          className={cn(
            "inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors",
            activeTab === "categories"
              ? "border-bottle text-forest"
              : "border-transparent text-ink-muted hover:text-charcoal"
          )}
        >
          <FolderTree className="size-4" />
          Categories
          <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-charcoal">
            {categories.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "collections"}
          onClick={() => setActiveTab("collections")}
          className={cn(
            "inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors",
            activeTab === "collections"
              ? "border-bottle text-forest"
              : "border-transparent text-ink-muted hover:text-charcoal"
          )}
        >
          <Layers className="size-4" />
          Collections
          <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-charcoal">
            {collections.length}
          </span>
        </button>
      </div>

      {/* TAB 1: CATEGORIES */}
      {activeTab === "categories" && (
        <section className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:min-w-[220px] sm:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
              <Input
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="Search categories..."
                className="h-11 pl-10"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <select
                aria-label="Filter categories by visibility"
                value={catVisFilter}
                onChange={(e) => setCatVisFilter(e.target.value as typeof catVisFilter)}
                className="h-11 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
              >
                <option value="all">All Visibility</option>
                <option value="visible">Visible</option>
                <option value="hidden">Hidden</option>
              </select>

              <select
                aria-label="Filter categories by featured status"
                value={catFeatFilter}
                onChange={(e) => setCatFeatFilter(e.target.value as typeof catFeatFilter)}
                className="h-11 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
              >
                <option value="all">All Categories</option>
                <option value="featured">Featured Only</option>
              </select>
            </div>

            <Button
              type="button"
              variant="admin"
              size="sm"
              onClick={() => setCatDrawer({ editing: null, presetParentId: null })}
              className="h-11 w-full px-4 sm:w-auto"
            >
              <Plus className="size-4" />
              Add Category
            </Button>
          </div>

          {/* Hierarchical Category List */}
          {filteredCategoryTree.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center space-y-3">
              <FolderTree className="mx-auto size-8 text-ink-muted/60" />
              <div>
                <p className="text-sm font-semibold text-charcoal">
                  {isCatFiltered ? "No matching categories" : "No categories yet"}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {isCatFiltered
                    ? "Try clearing your search or filters."
                    : "Create your first category to organize storefront products."}
                </p>
              </div>
              {!isCatFiltered && (
                <Button
                  type="button"
                  variant="admin"
                  size="sm"
                  onClick={() => setCatDrawer({ editing: null, presetParentId: null })}
                  className="h-10"
                >
                  <Plus className="size-4" />
                  Add Category
                </Button>
              )}
            </div>
          ) : (
            renderCategorySiblings(filteredCategoryTree)
          )}
        </section>
      )}

      {/* TAB 2: COLLECTIONS */}
      {activeTab === "collections" && (
        <section className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:min-w-[220px] sm:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
              <Input
                value={colSearch}
                onChange={(e) => setColSearch(e.target.value)}
                placeholder="Search collections..."
                className="h-11 pl-10"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <select
                aria-label="Filter collections by visibility"
                value={colVisFilter}
                onChange={(e) => setColVisFilter(e.target.value as typeof colVisFilter)}
                className="h-11 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
              >
                <option value="all">All Visibility</option>
                <option value="visible">Visible</option>
                <option value="hidden">Hidden</option>
              </select>

              <select
                aria-label="Filter collections by featured status"
                value={colFeatFilter}
                onChange={(e) => setColFeatFilter(e.target.value as typeof colFeatFilter)}
                className="h-11 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
              >
                <option value="all">All Collections</option>
                <option value="featured">Featured Only</option>
              </select>
            </div>

            <Button
              type="button"
              variant="admin"
              size="sm"
              onClick={() => setColDrawer({ editing: null })}
              className="h-11 w-full px-4 sm:w-auto"
            >
              <Plus className="size-4" />
              Add Collection
            </Button>
          </div>

          {/* Sortable Collections List */}
          {filteredCollections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center space-y-3">
              <Layers className="mx-auto size-8 text-ink-muted/60" />
              <div>
                <p className="text-sm font-semibold text-charcoal">
                  {isColFiltered ? "No matching collections" : "No collections yet"}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {isColFiltered
                    ? "Try clearing your search or filters."
                    : "Create a curated or seasonal collection to feature products."}
                </p>
              </div>
              {!isColFiltered && (
                <Button
                  type="button"
                  variant="admin"
                  size="sm"
                  onClick={() => setColDrawer({ editing: null })}
                  className="h-10"
                >
                  <Plus className="size-4" />
                  Add Collection
                </Button>
              )}
            </div>
          ) : !isColFiltered && filteredCollections.length > 1 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleCollectionDragEnd}
            >
              <SortableContext
                items={filteredCollections.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {filteredCollections.map((col, idx) => (
                    <SortableCollectionItem
                      key={col.id}
                      col={col}
                      index={idx}
                      total={filteredCollections.length}
                      canDrag
                      onEdit={() => setColDrawer({ editing: col })}
                      onManageProducts={() => setManageProductsCol(col)}
                      onToggleVisible={() =>
                        void patchCollectionQuick(
                          col,
                          { isActive: col.isActive === false },
                          col.isActive === false
                            ? `${col.name} is now visible on storefront.`
                            : `${col.name} hidden from storefront.`
                        )
                      }
                      onToggleFeatured={() =>
                        void patchCollectionQuick(
                          col,
                          { isFeatured: !col.isFeatured },
                          col.isFeatured
                            ? `Removed featured status from ${col.name}.`
                            : `${col.name} marked as featured.`
                        )
                      }
                      onMove={(delta) => moveCollection(idx, delta)}
                      onDelete={() =>
                        setDeleteTarget({
                          kind: "collection",
                          id: col.id,
                          name: col.name,
                          productCount: col.productCount ?? 0,
                          subcategoryCount: 0,
                          isActive: col.isActive !== false,
                        })
                      }
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <div className="space-y-2">
              {filteredCollections.map((col, idx) => (
                <SortableCollectionItem
                  key={col.id}
                  col={col}
                  index={idx}
                  total={filteredCollections.length}
                  canDrag={false}
                  onEdit={() => setColDrawer({ editing: col })}
                  onManageProducts={() => setManageProductsCol(col)}
                  onToggleVisible={() =>
                    void patchCollectionQuick(
                      col,
                      { isActive: col.isActive === false },
                      col.isActive === false
                        ? `${col.name} is now visible on storefront.`
                        : `${col.name} hidden from storefront.`
                    )
                  }
                  onToggleFeatured={() =>
                    void patchCollectionQuick(
                      col,
                      { isFeatured: !col.isFeatured },
                      col.isFeatured
                        ? `Removed featured status from ${col.name}.`
                        : `${col.name} marked as featured.`
                    )
                  }
                  onMove={(delta) => moveCollection(idx, delta)}
                  onDelete={() =>
                    setDeleteTarget({
                      kind: "collection",
                      id: col.id,
                      name: col.name,
                      productCount: col.productCount ?? 0,
                      subcategoryCount: 0,
                      isActive: col.isActive !== false,
                    })
                  }
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Drawers & Protection Dialogs */}
      <AnimatePresence>
        {catDrawer && (
          <CategoryFormDrawer
            key={catDrawer.editing?.id ?? `new-cat-${catDrawer.presetParentId ?? "root"}`}
            editing={catDrawer.editing}
            presetParentId={catDrawer.presetParentId}
            allCategories={categories}
            onClose={() => setCatDrawer(null)}
            onSaved={refresh}
          />
        )}

        {colDrawer && (
          <CollectionFormDrawer
            key={colDrawer.editing?.id ?? "new-col"}
            editing={colDrawer.editing}
            totalCollections={collections.length}
            onClose={() => setColDrawer(null)}
            onSaved={refresh}
            onOpenManageProducts={(col) => {
              setColDrawer(null);
              setManageProductsCol(col);
            }}
          />
        )}

        {manageProductsCol && (
          <ManageCollectionProductsDrawer
            key={`products-${manageProductsCol.id}`}
            collection={manageProductsCol}
            onClose={() => setManageProductsCol(null)}
            onSaved={refresh}
          />
        )}
      </AnimatePresence>

      {deleteTarget && (
        <DeleteProtectedDialog
          target={deleteTarget}
          allCategories={categories}
          onClose={() => setDeleteTarget(null)}
          onHideInstead={async () => {
            const url =
              deleteTarget.kind === "category"
                ? `/api/admin/categories/${encodeURIComponent(deleteTarget.id)}`
                : `/api/admin/collections/${encodeURIComponent(deleteTarget.id)}`;
            const res = await fetch(url, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ isActive: false }),
            });
            if (!res.ok) {
              toast.error(`Could not hide ${deleteTarget.kind}.`);
              return;
            }
            toast.success(`${deleteTarget.name} hidden from storefront.`);
            await refresh();
          }}
          onConfirmDelete={async (reassignToCategoryId) => {
            const url =
              deleteTarget.kind === "category"
                ? `/api/admin/categories/${encodeURIComponent(deleteTarget.id)}`
                : `/api/admin/collections/${encodeURIComponent(deleteTarget.id)}`;
            const res = await fetch(url, {
              method: "DELETE",
              headers: reassignToCategoryId
                ? { "Content-Type": "application/json" }
                : undefined,
              body: reassignToCategoryId
                ? JSON.stringify({ reassignToCategoryId })
                : undefined,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              toast.error(data.message || `Could not delete ${deleteTarget.kind}.`);
              return;
            }
            toast.success(`${deleteTarget.name} deleted.`);
            await refresh();
          }}
        />
      )}
    </div>
  );
}
