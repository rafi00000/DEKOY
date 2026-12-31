"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/layout/Logo";
import {
  MOTION_DURATIONS,
  WELCOME_SESSION_KEY,
  shouldShowWelcomeAnimation,
} from "@/lib/motionPresets";
import { cn } from "@/lib/utils";

/**
 * Subtle, once-per-session DEKOY brand welcome intro (~1.1s total).
 *
 * Pure GPU-composited CSS implementation (opacity + transform only, zero
 * framer-motion/motion runtime in the root layout bundle):
 * - Plays ONLY on first storefront homepage ("/") entry per browser session
 * - Skipped on refreshes, route changes, direct product/checkout/account/admin links,
 *   and whenever prefers-reduced-motion is enabled
 * - Renders storefront concurrently underneath (zero blocked fetches or SSR delay)
 * - Strict-Mode safe: preserves pre-hydration curtain across dev double-invocation
 */
export function WelcomeAnimation() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<"idle" | "showing" | "exiting" | "done">("idle");
  const finishedRef = useRef(false);

  useEffect(() => {
    if (finishedRef.current) return;

    const root = document.documentElement;
    const clearRootAttr = () => {
      delete root.dataset.dekoyWelcome;
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const isBootstrapPending =
      root.dataset.dekoyWelcome === "pending" ||
      root.dataset.dekoyWelcome === "active";

    let sessionSeen = false;
    try {
      sessionSeen = Boolean(window.sessionStorage.getItem(WELCOME_SESSION_KEY));
    } catch {
      sessionSeen = true;
    }

    const eligible =
      !reduced &&
      (isBootstrapPending ||
        shouldShowWelcomeAnimation({
          pathname: pathname || window.location.pathname,
          sessionSeen,
          reducedMotion: reduced,
        }));

    if (!eligible) {
      clearRootAttr();
      return;
    }

    let cancelled = false;
    let handoffRaf = 0;

    // Schedule React overlay mount; only mark sessionStorage once actually running
    // (prevents React 19 Strict Mode double-effect cleanup from aborting the intro)
    const startRaf = window.requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        window.sessionStorage.setItem(WELCOME_SESSION_KEY, "1");
      } catch {
        // ignore storage restrictions
      }
      setPhase("showing");
      handoffRaf = window.requestAnimationFrame(() => {
        if (!cancelled && root.dataset.dekoyWelcome === "pending") {
          root.dataset.dekoyWelcome = "active";
        }
      });
    });

    // Begin smooth GPU fade-out so total perceived duration stays ~1050-1150ms
    const exitDelayMs = Math.round(
      MOTION_DURATIONS.welcomeLogo * 1000 + MOTION_DURATIONS.welcomeHoldMs
    );
    const exitTimer = window.setTimeout(() => {
      if (cancelled) return;
      root.dataset.dekoyWelcome = "revealing";
      setPhase("exiting");
    }, exitDelayMs);

    // Hard upper-bound cleanup (never traps user even if transition events pause)
    const doneTimer = window.setTimeout(() => {
      if (cancelled) return;
      finishedRef.current = true;
      setPhase("done");
      clearRootAttr();
    }, MOTION_DURATIONS.welcomeMaxTotalMs);

    // If user switches tabs mid-intro, complete quietly so returning is instant
    const handleVisibility = () => {
      if (document.hidden) {
        finishedRef.current = true;
        window.clearTimeout(exitTimer);
        window.clearTimeout(doneTimer);
        setPhase("done");
        clearRootAttr();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(startRaf);
      if (handoffRaf) window.cancelAnimationFrame(handoffRaf);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (finishedRef.current) {
        clearRootAttr();
      }
    };
  }, [pathname]);

  if (phase !== "showing" && phase !== "exiting") {
    return null;
  }

  const isExiting = phase === "exiting";

  return (
    <div
      data-testid="dekoy-welcome-overlay"
      aria-hidden="true"
      onTransitionEnd={(e) => {
        if (isExiting && e.target === e.currentTarget && e.propertyName === "opacity") {
          finishedRef.current = true;
          setPhase("done");
          delete document.documentElement.dataset.dekoyWelcome;
        }
      }}
      className={cn(
        "fixed inset-0 z-[85] flex flex-col items-center justify-center bg-[#003D2E] px-6 select-none transition-[opacity,transform] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
        isExiting
          ? "pointer-events-none -translate-y-2.5 opacity-0"
          : "pointer-events-auto translate-y-0 opacity-100"
      )}
    >
      <div className="dekoy-welcome-logo flex flex-col items-center">
        <Logo
          variant="lockup"
          tone="light"
          className="h-11 w-auto sm:h-14"
        />
      </div>

      {/* Minimal Warm Ivory hairline beneath the original DEKOY logo */}
      <span className="dekoy-welcome-line mt-5 block h-px w-16 origin-center bg-[#F8F7F2]/45" />
    </div>
  );
}
