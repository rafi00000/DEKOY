import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { settingsPatch } = require(
  path.resolve(__dirname, "../../../backend/src/storeSettingsValidation.js")
);

describe("Store Settings & CMS Validation", () => {
  it("accepts valid CMS content, brandStoryImage, sizeGuides, and nullable page resets", () => {
    const res = settingsPatch.safeParse({
      storeName: "DEKOY",
      currencyCode: "BDT",
      currencySymbol: "৳",
      timezone: "Asia/Dhaka",
      sizeGuides: [
        {
          key: "Tops",
          title: "Tops (Inches)",
          note: "Relaxed fit",
          columns: ["Size", "Chest", "Length"],
          rows: [
            ["M", "40", "28"],
            ["L", "42", "29"],
          ],
        },
      ],
      storefrontContent: {
        siteTitle: "DEKOY Studio",
        brandStoryImage: "dekoy/banners/story-01",
        shopEyebrow: "Catalog",
        shopTitle: "All Pieces",
        shopDescription: "Curated everyday clothing.",
        navigation: null,
        pages: {
          about: { title: "About", description: "Story", body: "Built in Dhaka." },
          faq: null,
        },
      },
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.sizeGuides?.[0].key).toBe("tops");
    }
  });

  it("rejects duplicate size guide keys and unsafe links", () => {
    const dup = settingsPatch.safeParse({
      sizeGuides: [
        { key: "tops", title: "A", columns: ["Size", "Chest"], rows: [["M", "40"]] },
        { key: "TOPS", title: "B", columns: ["Size", "Chest"], rows: [["L", "42"]] },
      ],
    });
    expect(dup.success).toBe(false);

    const badLink = settingsPatch.safeParse({
      storefrontContent: {
        navigation: [{ label: "Bad", href: "javascript:alert(1)" }],
      },
    });
    expect(badLink.success).toBe(false);
  });
});
