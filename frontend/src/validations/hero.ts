import { z } from "zod";

/**
 * Validates relative paths (/shop, /collections/hoodies) or safe https:// URLs.
 * Rejects javascript:, data:, and protocol-relative // URLs.
 */
export function isSafeCtaUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const safeUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine(isSafeCtaUrl, "URL must be a relative path (/...) or https:// URL");

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || isSafeCtaUrl(v), "Invalid URL format")
  .optional()
  .default("");

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a 6-digit hex color (e.g. #003D2E)");

const focalPointSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});

export const heroSlideInputSchema = z
  .object({
    internalName: z.string().trim().min(2).max(120),
    desktopImage: z.string().trim().min(1, "Desktop image is required"),
    mobileImage: z.string().trim().nullable().optional(),
    imageAlt: z.string().trim().min(2, "Alt text is required").max(240),
    eyebrow: z.string().trim().max(80).optional().default(""),
    heading: z.string().trim().min(2, "Heading is required").max(180),
    subtitle: z.string().trim().max(360).optional().default(""),
    primaryCtaLabel: z.string().trim().min(1, "Primary CTA label is required").max(60),
    primaryCtaUrl: safeUrlSchema,
    secondaryCtaLabel: z.string().trim().max(60).optional().default(""),
    secondaryCtaUrl: optionalSafeUrlSchema,
    textAlignment: z.enum(["left", "center", "right"]).default("left"),
    textColor: hexColorSchema.default("#F8F7F2"),
    overlayColor: hexColorSchema.default("#003D2E"),
    overlayOpacity: z.number().int().min(0).max(85).default(45),
    desktopFocalPoint: focalPointSchema.default({ x: 50, y: 50 }),
    mobileFocalPoint: focalPointSchema.default({ x: 50, y: 35 }),
    isActive: z.boolean().default(true),
    publicationStatus: z.enum(["draft", "published"]).default("draft"),
    startsAt: z.string().datetime().nullable().optional(),
    endsAt: z.string().datetime().nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.startsAt && data.endsAt) {
        return new Date(data.endsAt).getTime() > new Date(data.startsAt).getTime();
      }
      return true;
    },
    {
      message: "End schedule must be strictly after start schedule",
      path: ["endsAt"],
    }
  );

export const heroSettingsInputSchema = z.object({
  isEnabled: z.boolean(),
  autoplayEnabled: z.boolean(),
  autoplayIntervalMs: z.number().int().min(4000).max(12000),
  fallbackHeading: z.string().trim().min(2).max(180),
  fallbackSubtitle: z.string().trim().max(360).default(""),
  fallbackCtaLabel: z.string().trim().min(1).max(60),
  fallbackCtaUrl: safeUrlSchema,
});

export const reorderSlidesSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});
