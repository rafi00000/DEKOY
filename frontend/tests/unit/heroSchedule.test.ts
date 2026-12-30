import { describe, expect, it } from "vitest";
import {
  computeNextHeroRevalidateSeconds,
  filterPublicHeroSlides,
} from "@/services/heroService";
import { isSafeCtaUrl, heroSlideInputSchema } from "@/validations/hero";
import type { HeroSlideDTO } from "@/types/storefront";

function makeSlide(overrides: Partial<HeroSlideDTO> = {}): HeroSlideDTO {
  return {
    id: "s1",
    internalName: "Slide",
    desktopImage: "dekoy/hero/1",
    imageAlt: "DEKOY campaign",
    heading: "Heading",
    primaryCtaLabel: "Shop",
    primaryCtaUrl: "/shop",
    textAlignment: "left",
    textColor: "#F8F7F2",
    overlayColor: "#003D2E",
    overlayOpacity: 45,
    desktopFocalPoint: { x: 50, y: 50 },
    mobileFocalPoint: { x: 50, y: 35 },
    sortOrder: 0,
    isActive: true,
    publicationStatus: "published",
    ...overrides,
  };
}

describe("Hero CMS visibility & scheduling", () => {
  const now = new Date("2026-12-30T12:00:00.000Z");

  it("never exposes drafts, inactive, future, or expired slides publicly", () => {
    const slides: HeroSlideDTO[] = [
      makeSlide({ id: "live-2", sortOrder: 2 }),
      makeSlide({ id: "draft", publicationStatus: "draft", sortOrder: 0 }),
      makeSlide({ id: "inactive", isActive: false, sortOrder: 1 }),
      makeSlide({
        id: "future",
        startsAt: "2026-12-30T13:00:00.000Z",
        sortOrder: 3,
      }),
      makeSlide({
        id: "expired",
        endsAt: "2026-12-30T11:59:00.000Z",
        sortOrder: 4,
      }),
      makeSlide({
        id: "live-1",
        startsAt: "2026-12-30T10:00:00.000Z",
        endsAt: "2026-12-30T15:00:00.000Z",
        sortOrder: 1,
      }),
    ];

    const visible = filterPublicHeroSlides(slides, now);
    expect(visible.map((s) => s.id)).toEqual(["live-1", "live-2"]);
  });

  it("computes next scheduled boundary TTL accurately", () => {
    const slides: HeroSlideDTO[] = [
      makeSlide({ startsAt: "2026-12-30T12:01:30.000Z" }),
    ];
    expect(computeNextHeroRevalidateSeconds(slides, now)).toBe(90);
  });

  it("rejects unsafe CTA URLs and invalid schedule ranges", () => {
    expect(isSafeCtaUrl("/shop")).toBe(true);
    expect(isSafeCtaUrl("https://dekoybd.com/shop")).toBe(true);
    expect(isSafeCtaUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeCtaUrl("//evil.example.com")).toBe(false);

    const badSchedule = heroSlideInputSchema.safeParse({
      internalName: "Test",
      desktopImage: "dekoy/hero/1",
      imageAlt: "Test alt",
      heading: "Test",
      primaryCtaLabel: "Shop",
      primaryCtaUrl: "/shop",
      startsAt: "2026-12-31T12:00:00.000Z",
      endsAt: "2026-12-30T12:00:00.000Z",
    });
    expect(badSchedule.success).toBe(false);
  });
});
