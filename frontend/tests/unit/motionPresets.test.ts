import { describe, expect, it } from "vitest";
import {
  MOTION_DURATIONS,
  shouldShowWelcomeAnimation,
  shouldTrackAnchorNavigation,
} from "@/lib/motionPresets";

describe("motionPresets — Welcome Animation & Navigation Progress Policies", () => {
  describe("shouldShowWelcomeAnimation", () => {
    it("plays on first storefront homepage visit in a fresh session", () => {
      expect(
        shouldShowWelcomeAnimation({
          pathname: "/",
          sessionSeen: false,
          reducedMotion: false,
        })
      ).toBe(true);
    });

    it("never replays within the same browser session (refresh or return)", () => {
      expect(
        shouldShowWelcomeAnimation({
          pathname: "/",
          sessionSeen: true,
          reducedMotion: false,
        })
      ).toBe(false);
    });

    it("skips completely when prefers-reduced-motion is enabled", () => {
      expect(
        shouldShowWelcomeAnimation({
          pathname: "/",
          sessionSeen: false,
          reducedMotion: true,
        })
      ).toBe(false);
    });

    it("never interrupts direct product, checkout, cart, account, auth, tracking, or admin URLs", () => {
      const bypassPaths = [
        "/products/atelier-heavyweight-hoodie",
        "/checkout",
        "/cart",
        "/login",
        "/register",
        "/account",
        "/account/orders",
        "/track",
        "/admin",
        "/admin/orders",
      ];

      for (const path of bypassPaths) {
        expect(
          shouldShowWelcomeAnimation({
            pathname: path,
            sessionSeen: false,
            reducedMotion: false,
          })
        ).toBe(false);
      }
    });

    it("keeps total welcome duration strictly within 1000-1400ms", () => {
      expect(MOTION_DURATIONS.welcomeMaxTotalMs).toBeGreaterThanOrEqual(1000);
      expect(MOTION_DURATIONS.welcomeMaxTotalMs).toBeLessThanOrEqual(1400);
    });
  });

  describe("shouldTrackAnchorNavigation", () => {
    const origin = "http://localhost:3000";

    it("tracks internal route transitions across storefront and admin pages", () => {
      expect(
        shouldTrackAnchorNavigation({
          href: "/products/atelier-heavyweight-hoodie",
          currentPathname: "/",
          currentSearch: "",
          origin,
        })
      ).toBe(true);

      expect(
        shouldTrackAnchorNavigation({
          href: "/shop?category=hoodies",
          currentPathname: "/shop",
          currentSearch: "",
          origin,
        })
      ).toBe(true);
    });

    it("ignores same-route clicks, hash links, external domains, downloads, and modified clicks", () => {
      expect(
        shouldTrackAnchorNavigation({
          href: "/shop",
          currentPathname: "/shop",
          currentSearch: "",
          origin,
        })
      ).toBe(false);

      expect(
        shouldTrackAnchorNavigation({
          href: "#new-arrivals",
          currentPathname: "/",
          currentSearch: "",
          origin,
        })
      ).toBe(false);

      expect(
        shouldTrackAnchorNavigation({
          href: "https://www.facebook.com/DekoyBD",
          currentPathname: "/",
          currentSearch: "",
          origin,
        })
      ).toBe(false);

      expect(
        shouldTrackAnchorNavigation({
          href: "/products/hoodie",
          currentPathname: "/",
          currentSearch: "",
          metaKey: true,
          origin,
        })
      ).toBe(false);

      expect(
        shouldTrackAnchorNavigation({
          href: "/products/hoodie",
          currentPathname: "/",
          currentSearch: "",
          target: "_blank",
          origin,
        })
      ).toBe(false);

      expect(
        shouldTrackAnchorNavigation({
          href: "/invoice.pdf",
          currentPathname: "/account/orders",
          currentSearch: "",
          download: true,
          origin,
        })
      ).toBe(false);
    });
  });
});
