import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { fetchBackendRead, getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import type { HeroSlideDocument } from "@/models/HeroSlide";
import type { HeroSettingsDTO, HeroSlideDTO } from "@/types/storefront";

export const HERO_CACHE_TAG = "hero";

interface RawHeroPayload {
  slides: HeroSlideDTO[];
  settings: HeroSettingsDTO;
}

const DEFAULT_HERO_SETTINGS: HeroSettingsDTO = {
  layout: "split",
  isEnabled: true,
  autoplayEnabled: true,
  autoplayIntervalMs: 8000,
  fallbackHeading: "",
  fallbackSubtitle: "",
  fallbackCtaLabel: "Shop Collection",
  fallbackCtaUrl: "/shop",
};

const MEM_TTL_MS = 30_000;
let memHero: { data: RawHeroPayload; expiresAt: number } | null = null;
let inflightHero: Promise<RawHeroPayload> | null = null;

function toSlideDTO(doc: HeroSlideDocument): HeroSlideDTO {
  return {
    id: doc._id.toString(),
    internalName: doc.internalName,
    desktopImage: doc.desktopImage,
    mobileImage: doc.mobileImage ?? null,
    imageAlt: doc.imageAlt,
    eyebrow: doc.eyebrow ?? "",
    heading: doc.heading,
    subtitle: doc.subtitle ?? "",
    primaryCtaLabel: doc.primaryCtaLabel,
    primaryCtaUrl: doc.primaryCtaUrl,
    secondaryCtaLabel: doc.secondaryCtaLabel ?? "",
    secondaryCtaUrl: doc.secondaryCtaUrl ?? "",
    textAlignment: doc.textAlignment ?? "left",
    textColor: doc.textColor ?? "#F8F7F2",
    overlayColor: doc.overlayColor ?? "#003D2E",
    overlayOpacity: doc.overlayOpacity ?? 45,
    desktopFocalPoint: doc.desktopFocalPoint ?? { x: 50, y: 50 },
    mobileFocalPoint: doc.mobileFocalPoint ?? { x: 50, y: 35 },
    sortOrder: doc.sortOrder ?? 0,
    isActive: doc.isActive ?? true,
    publicationStatus: doc.publicationStatus ?? "draft",
    startsAt: doc.startsAt ? doc.startsAt.toISOString() : null,
    endsAt: doc.endsAt ? doc.endsAt.toISOString() : null,
    createdAt: doc.createdAt ? doc.createdAt.toISOString() : undefined,
    updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : undefined,
  };
}

export function filterPublicHeroSlides(
  slides: HeroSlideDTO[],
  now = new Date()
): HeroSlideDTO[] {
  const nowMs = now.getTime();
  return slides
    .filter((s) => {
      if (!s.isActive || s.publicationStatus !== "published") return false;
      if (s.startsAt && new Date(s.startsAt).getTime() > nowMs) return false;
      if (s.endsAt && new Date(s.endsAt).getTime() <= nowMs) return false;
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function computeNextHeroRevalidateSeconds(
  slides: HeroSlideDTO[],
  now = new Date(),
  maxTtlSeconds = 300
): number {
  const nowMs = now.getTime();
  let earliestMs = Infinity;

  for (const s of slides) {
    if (!s.isActive || s.publicationStatus !== "published") continue;
    if (s.startsAt) {
      const startMs = new Date(s.startsAt).getTime();
      if (startMs > nowMs && startMs < earliestMs) earliestMs = startMs;
    }
    if (s.endsAt) {
      const endMs = new Date(s.endsAt).getTime();
      if (endMs > nowMs && endMs < earliestMs) earliestMs = endMs;
    }
  }

  if (!Number.isFinite(earliestMs)) return maxTtlSeconds;
  const diffSec = Math.ceil((earliestMs - nowMs) / 1000);
  return Math.max(5, Math.min(maxTtlSeconds, diffSec));
}

async function fetchHeroFromSource(): Promise<RawHeroPayload> {
  if (isBackendApiConfigured()) {
    const res = await fetchBackendRead(`${getBackendApiUrl()}/hero`, {
      next: { tags: [HERO_CACHE_TAG], revalidate: 60 },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        slides?: HeroSlideDTO[];
        settings?: HeroSettingsDTO;
      };
      if (data.settings) {
        return {
          slides: data.slides ?? [],
          settings: { ...DEFAULT_HERO_SETTINGS, ...data.settings },
        };
      }
    }
    throw new Error("Homepage hero unavailable.");
  }

  const { connectToDatabase, isDatabaseConfigured } = await import("@/lib/mongodb");
  if (!isDatabaseConfigured()) {
    throw new Error("Homepage hero source is not configured.");
  }

  const [{ HeroSettingsModel }, { HeroSlideModel }] = await Promise.all([
    import("@/models/HeroSettings"),
    import("@/models/HeroSlide"),
  ]);

  await connectToDatabase();
  const [rawSlides, rawSettings] = await Promise.all([
    HeroSlideModel.find({ isActive: true, publicationStatus: "published" })
      .sort({ sortOrder: 1, updatedAt: -1 })
      .lean<HeroSlideDocument[]>(),
    HeroSettingsModel.findOne({ key: "default" }).lean<HeroSettingsDTO | null>(),
  ]);

  const settings: HeroSettingsDTO = rawSettings
    ? {
        layout: rawSettings.layout === "full" ? "full" : "split",
        isEnabled: rawSettings.isEnabled ?? true,
        autoplayEnabled: rawSettings.autoplayEnabled ?? true,
        autoplayIntervalMs: rawSettings.autoplayIntervalMs ?? 8000,
        fallbackHeading: rawSettings.fallbackHeading ?? "",
        fallbackSubtitle: rawSettings.fallbackSubtitle ?? "",
        fallbackCtaLabel: rawSettings.fallbackCtaLabel ?? "Shop Collection",
        fallbackCtaUrl: rawSettings.fallbackCtaUrl ?? "/shop",
      }
    : DEFAULT_HERO_SETTINGS;

  return {
    slides: rawSlides.map(toSlideDTO),
    settings,
  };
}

const getNextCachedRawHero = unstable_cache(
  fetchHeroFromSource,
  ["dekoy-public-hero-v3"],
  { tags: [HERO_CACHE_TAG], revalidate: 60 }
);

async function getCachedRawHero(): Promise<RawHeroPayload> {
  const now = Date.now();
  if (memHero && memHero.expiresAt > now) {
    return memHero.data;
  }
  if (!inflightHero) {
    inflightHero = getNextCachedRawHero()
      .then((data) => {
        memHero = { data, expiresAt: Date.now() + MEM_TTL_MS };
        return data;
      })
      .finally(() => {
        inflightHero = null;
      });
  }
  return inflightHero;
}

export async function getPublishedHeroData(): Promise<RawHeroPayload> {
  const { slides, settings } = await getCachedRawHero();
  if (!settings.isEnabled) {
    return { slides: [], settings };
  }
  return {
    slides: filterPublicHeroSlides(slides, new Date()),
    settings,
  };
}

export async function getAdminHeroData(backendToken?: string): Promise<RawHeroPayload> {
  if (isBackendApiConfigured() && backendToken) {
    const res = await fetch(`${getBackendApiUrl()}/admin/hero/slides`, {
      headers: { Authorization: `Bearer ${backendToken}` },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Backend returned ${res.status}`);
    }
    return (await res.json()) as RawHeroPayload;
  }

  const [{ connectToDatabase }, { HeroSettingsModel }, { HeroSlideModel }] =
    await Promise.all([
      import("@/lib/mongodb"),
      import("@/models/HeroSettings"),
      import("@/models/HeroSlide"),
    ]);

  await connectToDatabase();
  const [rawSlides, rawSettings] = await Promise.all([
    HeroSlideModel.find({}).sort({ sortOrder: 1, updatedAt: -1 }).lean<HeroSlideDocument[]>(),
    HeroSettingsModel.findOne({ key: "default" }).lean<HeroSettingsDTO | null>(),
  ]);

  const settings: HeroSettingsDTO = rawSettings
    ? {
        layout: rawSettings.layout === "full" ? "full" : "split",
        isEnabled: rawSettings.isEnabled ?? true,
        autoplayEnabled: rawSettings.autoplayEnabled ?? true,
        autoplayIntervalMs: rawSettings.autoplayIntervalMs ?? 8000,
        fallbackHeading: rawSettings.fallbackHeading ?? "",
        fallbackSubtitle: rawSettings.fallbackSubtitle ?? "",
        fallbackCtaLabel: rawSettings.fallbackCtaLabel ?? "Shop Collection",
        fallbackCtaUrl: rawSettings.fallbackCtaUrl ?? "/shop",
      }
    : DEFAULT_HERO_SETTINGS;

  return {
    slides: rawSlides.map(toSlideDTO),
    settings,
  };
}

export function revalidateHeroCache() {
  memHero = null;
  inflightHero = null;
  revalidateTag(HERO_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
}
