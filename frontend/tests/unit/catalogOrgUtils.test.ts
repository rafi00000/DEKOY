import { describe, expect, it } from "vitest";
import {
  buildCategoryTree,
  buildDefaultSeo,
  getDescendantIds,
  isAutomaticCollection,
  reorderSiblingIds,
  wouldCreateCycle,
} from "@/lib/catalogOrgUtils";
import type { CategoryDTO } from "@/types/storefront";

const SAMPLE_CATS: CategoryDTO[] = [
  { id: "c1", name: "Shirts", slug: "shirts", parentId: null, sortOrder: 1 },
  { id: "c2", name: "Hoodies", slug: "hoodies", parentId: null, sortOrder: 0 },
  { id: "c3", name: "Casual Shirts", slug: "casual-shirts", parentId: "c1", sortOrder: 1 },
  { id: "c4", name: "Formal Shirts", slug: "formal-shirts", parentId: "c1", sortOrder: 0 },
  { id: "c5", name: "Linen Casual", slug: "linen-casual", parentId: "c3", sortOrder: 0 },
];

describe("catalogOrgUtils — Hierarchy, Cycle Guard, Reordering & SEO", () => {
  it("builds a sorted hierarchical category tree with accurate depths", () => {
    const tree = buildCategoryTree(SAMPLE_CATS);
    expect(tree.map((n) => n.name)).toEqual(["Hoodies", "Shirts"]);
    expect(tree[1].children.map((n) => n.name)).toEqual([
      "Formal Shirts",
      "Casual Shirts",
    ]);
    expect(tree[1].children[1].children.map((n) => n.name)).toEqual(["Linen Casual"]);
    expect(tree[1].children[1].children[0].depth).toBe(2);
  });

  it("collects all descendants and blocks self-loops and multi-level circular parent assignments", () => {
    const desc = getDescendantIds(SAMPLE_CATS, "c1");
    expect(Array.from(desc).sort()).toEqual(["c3", "c4", "c5"]);

    expect(wouldCreateCycle(SAMPLE_CATS, "c1", "c1")).toBe(true);
    expect(wouldCreateCycle(SAMPLE_CATS, "c1", "c3")).toBe(true);
    expect(wouldCreateCycle(SAMPLE_CATS, "c1", "c5")).toBe(true);
    expect(wouldCreateCycle(SAMPLE_CATS, "c1", "c2")).toBe(false);
    expect(wouldCreateCycle(SAMPLE_CATS, "c3", null)).toBe(false);
  });

  it("distinguishes automatic rule collections from manual curated collections", () => {
    expect(isAutomaticCollection({ slug: "new-arrivals", type: "curated" })).toBe(true);
    expect(isAutomaticCollection({ slug: "best-sellers", type: "curated" })).toBe(true);
    expect(isAutomaticCollection({ slug: "winter-sale", type: "sale" })).toBe(true);
    expect(isAutomaticCollection({ slug: "winter-core", type: "seasonal" })).toBe(false);
    expect(isAutomaticCollection({ slug: "atelier-edit", type: "editorial" })).toBe(false);
  });

  it("reorders sibling IDs immutably without altering unrelated entries", () => {
    const orig = ["a", "b", "c", "d"];
    expect(reorderSiblingIds(orig, "c", "a")).toEqual(["c", "a", "b", "d"]);
    expect(reorderSiblingIds(orig, "a", "b")).toEqual(["b", "a", "c", "d"]);
    expect(orig).toEqual(["a", "b", "c", "d"]);
  });

  it("generates sensible default SEO metadata when custom values are blank", () => {
    const catSeo = buildDefaultSeo("Casual Shirts", "", "category");
    expect(catSeo.title).toBe("Casual Shirts — DEKOY");
    expect(catSeo.description).toContain("Casual Shirts");

    const colSeo = buildDefaultSeo("Winter Core", "Heavyweight fleece drops", "collection");
    expect(colSeo.title).toBe("Winter Core — DEKOY");
    expect(colSeo.description).toBe("Heavyweight fleece drops");
  });
});
