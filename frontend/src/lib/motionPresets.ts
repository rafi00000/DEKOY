import type { Transition, Variants } from "motion/react";

export const DEKOY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const WELCOME_SESSION_KEY = "dekoy:welcome-seen";

export const MOTION_DURATIONS = {
  welcomeLogo: 0.4,
  welcomeLine: 0.32,
  welcomeHoldMs: 260,
  welcomeExit: 0.42,
  welcomeMaxTotalMs: 1350,
  storefrontReveal: 0.35,
  navProgressDelayMs: 120,
  navProgressTimeoutMs: 10000,
  sectionReveal: 0.32,
  staggerStep: 0.05,
  imageRevealMs: 240,
  successCheck: 0.62,
} as const;

export const CALM_TRANSITION: Transition = {
  duration: MOTION_DURATIONS.sectionReveal,
  ease: DEKOY_EASE,
};

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.sectionReveal,
      ease: DEKOY_EASE,
    },
  },
};

export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: MOTION_DURATIONS.staggerStep,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.sectionReveal,
      ease: DEKOY_EASE,
    },
  },
};

/**
 * Pure policy check determining whether the first-visit storefront welcome
 * animation should play.
 *
 * Rules:
 * - Only on the storefront homepage ("/")
 * - Only once per browser session (when sessionFlag is absent)
 * - Never on direct product, checkout, cart, account, auth, tracking, or admin URLs
 * - Never when prefers-reduced-motion is enabled
 */
export function shouldShowWelcomeAnimation({
  pathname,
  sessionSeen,
  reducedMotion,
}: {
  pathname: string;
  sessionSeen: boolean;
  reducedMotion: boolean;
}): boolean {
  if (reducedMotion || sessionSeen) return false;
  const normalized = pathname.split("?")[0].split("#")[0] || "/";
  return normalized === "/";
}

/**
 * Determines whether an anchor click should trigger the global navigation progress bar.
 */
export function shouldTrackAnchorNavigation({
  href,
  currentPathname,
  currentSearch,
  target,
  download,
  metaKey,
  ctrlKey,
  shiftKey,
  altKey,
  button,
  origin,
}: {
  href: string | null;
  currentPathname: string;
  currentSearch: string;
  target?: string | null;
  download?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  button?: number;
  origin: string;
}): boolean {
  if (!href) return false;
  if (download) return false;
  if (target && target !== "_self") return false;
  if (metaKey || ctrlKey || shiftKey || altKey || (typeof button === "number" && button !== 0)) {
    return false;
  }
  if (
    href.startsWith("#") ||
    href.startsWith("mailto:") ||
    href.startsWith("tel:") ||
    href.startsWith("javascript:")
  ) {
    return false;
  }

  try {
    const resolved = new URL(href, origin);
    if (resolved.origin !== origin) return false;
    const normalizedCurrentSearch = currentSearch
      ? currentSearch.startsWith("?")
        ? currentSearch
        : `?${currentSearch}`
      : "";
    if (
      resolved.pathname === currentPathname &&
      resolved.search === normalizedCurrentSearch
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
