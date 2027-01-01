const { z } = require("zod");

const string = (max) => z.string().trim().max(max);
const enabled = z.boolean();
const integer = (max) => z.number().int().min(0).max(max);

function safeLink(value) {
  if (/[\\\u0000-\u0020\u007f]/.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function safeMediaRef(value) {
  if (!value) return true;
  if (safeLink(value)) return true;
  // Allow Cloudinary public_ids (e.g. "dekoy/banners/story-01")
  return /^[a-zA-Z0-9][a-zA-Z0-9/_.-]{1,240}$/.test(value) && !value.includes("..");
}

const href = string(300).refine(
  (value) => value === "" || safeLink(value),
  "Enter a site path or HTTPS URL."
);
const socialHref = href.refine((value) => !value || value.startsWith("https://"), "Enter a valid HTTPS URL.");
const link = z.object({ label: string(60).min(1), href: href.refine(Boolean) }).strict();
const page = z
  .object({
    title: string(150).min(1),
    body: string(18000).min(1),
    description: string(300),
  })
  .strict();

const sizeGuide = z
  .object({
    key: string(40)
      .min(1)
      .transform((v) => v.toLowerCase())
      .refine((v) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v), "Size guide key must be lowercase alphanumeric/hyphens."),
    title: string(120).min(1),
    note: string(300).default(""),
    columns: z.array(string(40).min(1)).min(2).max(8),
    rows: z.array(z.array(string(40)).min(2).max(8)).min(1).max(24),
  })
  .strip();

const storefrontContent = z
  .object({
    siteTitle: string(150),
    siteDescription: string(300),
    tagline: string(200),
    location: string(200),
    editorialCollectionSlug: string(160).refine(
      (value) => !value || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
      "Collection slug must be lowercase letters, numbers, and hyphens."
    ),
    brandStoryImage: string(400).refine(safeMediaRef, "Invalid image path or URL."),
    shopEyebrow: string(80),
    shopTitle: string(120),
    shopDescription: string(400),
    navigation: z.array(link).max(12).nullable(),
    footerLinks: z.array(link).max(20).nullable(),
    pages: z
      .object({
        about: page.nullable().optional(),
        contact: page.nullable().optional(),
        faq: page.nullable().optional(),
        privacy: page.nullable().optional(),
        terms: page.nullable().optional(),
        shipping: page.nullable().optional(),
      })
      .strict(),
  })
  .partial()
  .strict();

const zone = z
  .object({
    name: string(100).min(1),
    feeMinor: integer(10000000),
    estimatedDays: string(80),
    isActive: enabled,
  })
  .strip();

const sections = [
  "hero",
  "categories",
  "new_arrivals",
  "editorial",
  "best_sellers",
  "seasonal_archive",
  "brand_story",
  "trust_strip",
];

const settingsPatch = z
  .object({
    storeName: string(100).min(1),
    currencyCode: z.literal("BDT"),
    currencySymbol: string(10).min(1),
    timezone: z.literal("Asia/Dhaka"),
    announcementEnabled: enabled,
    announcementText: string(240),
    announcementUrl: href,
    supportPhone: string(40).refine(
      (value) => !value || /^[+\d ()-]+$/.test(value),
      "Enter a valid phone number."
    ),
    supportEmail: z.union([z.email().max(254), z.literal("")]),
    facebookUrl: socialHref,
    instagramUrl: socialHref,
    supportEnabled: enabled,
    lowStockThreshold: integer(100000),
    freeDeliveryThresholdMinor: integer(100000000),
    deliveryZones: z
      .array(zone)
      .max(40)
      .refine(
        (entries) =>
          new Set(entries.map((entry) => entry.name.toLowerCase())).size === entries.length,
        "Delivery zone names must be unique."
      ),
    paymentMethods: z
      .array(
        z
          .object({
            code: z.literal("cod"),
            label: string(100).min(1),
            description: string(300),
            isActive: enabled,
          })
          .strip()
      )
      .max(1),
    invoiceConfig: z
      .object({
        businessName: string(100).min(1),
        address: string(300),
        footerNote: string(300),
      })
      .strip(),
    returnPolicy: string(3000),
    cancellationPolicy: string(3000),
    sizeGuides: z
      .array(sizeGuide)
      .max(20)
      .refine(
        (entries) => new Set(entries.map((e) => e.key)).size === entries.length,
        "Size guide keys must be unique."
      ),
    homepageSections: z
      .array(
        z
          .object({
            key: z.enum(sections),
            label: string(100),
            visible: enabled,
            sortOrder: integer(100),
          })
          .strip()
      )
      .max(sections.length)
      .refine(
        (entries) => new Set(entries.map((entry) => entry.key)).size === entries.length,
        "Homepage sections must be unique."
      ),
    storefrontContent,
  })
  .partial()
  .strict();

module.exports = { settingsPatch };
