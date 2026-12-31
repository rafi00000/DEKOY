import type { CategoryDTO, CollectionDTO } from "@/types/storefront";

export interface CategoryTreeNode extends CategoryDTO {
  children: CategoryTreeNode[];
  depth: number;
}

/**
 * Builds a clean, sorted hierarchical category tree from flat records.
 * Safely promotes any record with a missing or self-referencing parentId to root.
 */
export function buildCategoryTree(categories: CategoryDTO[]): CategoryTreeNode[] {
  const sorted = [...categories].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name)
  );
  const byId = new Map<string, CategoryTreeNode>();
  for (const cat of sorted) {
    byId.set(cat.id, { ...cat, children: [], depth: 0 });
  }

  const roots: CategoryTreeNode[] = [];
  for (const node of byId.values()) {
    const pid = node.parentId;
    if (pid && pid !== node.id && byId.has(pid) && !wouldCreateCycle(categories, node.id, pid)) {
      const parent = byId.get(pid)!;
      node.depth = parent.depth + 1;
      parent.children.push(node);
    } else {
      node.depth = 0;
      roots.push(node);
    }
  }

  const assignDepths = (nodes: CategoryTreeNode[], depth: number) => {
    for (const n of nodes) {
      n.depth = depth;
      n.children.sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name)
      );
      assignDepths(n.children, depth + 1);
    }
  };
  assignDepths(roots, 0);
  return roots;
}

/**
 * Collects all descendant IDs of a category so they can be disabled in the Parent picker.
 */
export function getDescendantIds(categories: CategoryDTO[], categoryId: string): Set<string> {
  const result = new Set<string>();
  const queue = [categoryId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const cat of categories) {
      if (cat.parentId === current && !result.has(cat.id)) {
        result.add(cat.id);
        queue.push(cat.id);
      }
    }
  }
  return result;
}

/**
 * Returns true if assigning `candidateParentId` as the parent of `categoryId`
 * would create a self-loop or circular ancestor chain.
 */
export function wouldCreateCycle(
  categories: CategoryDTO[],
  categoryId: string,
  candidateParentId: string | null | undefined
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === categoryId) return true;
  const byId = new Map(categories.map((c) => [c.id, c]));
  const visited = new Set<string>();
  let curr: string | null | undefined = candidateParentId;
  while (curr) {
    if (curr === categoryId) return true;
    if (visited.has(curr)) return true;
    visited.add(curr);
    curr = byId.get(curr)?.parentId;
  }
  return false;
}

/**
 * Identifies rule-based automatic collections so manual product assignment
 * never overwrites automatic storefront rules.
 */
export function isAutomaticCollection(col: Pick<CollectionDTO, "slug" | "type" | "isAutomatic">): boolean {
  if (col.isAutomatic !== undefined) return Boolean(col.isAutomatic);
  const s = (col.slug || "").toLowerCase();
  return col.type === "sale" || s === "new-arrivals" || s === "best-sellers" || s === "sale";
}

/**
 * Reorders an item within an ordered sibling array (used by both drag-and-drop
 * and accessible Move Up / Move Down buttons) without changing parentId.
 */
export function reorderSiblingIds(
  ids: string[],
  activeId: string,
  overId: string
): string[] {
  const oldIndex = ids.indexOf(activeId);
  const newIndex = ids.indexOf(overId);
  if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return ids;
  const next = [...ids];
  const [moved] = next.splice(oldIndex, 1);
  next.splice(newIndex, 0, moved);
  return next;
}

/**
 * Generates clean fallback SEO metadata when custom values are not entered.
 */
export function buildDefaultSeo(
  name: string,
  description: string,
  kind: "category" | "collection"
): { title: string; description: string } {
  const cleanName = name.trim();
  const cleanDesc = description.trim();
  return {
    title: cleanName ? `${cleanName} — DEKOY` : "DEKOY",
    description:
      cleanDesc ||
      (kind === "category"
        ? `Explore ${cleanName || "contemporary apparel"} from DEKOY.`
        : `Discover the ${cleanName || "curated"} collection from DEKOY.`),
  };
}
