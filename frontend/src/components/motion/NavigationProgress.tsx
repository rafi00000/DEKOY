"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  MOTION_DURATIONS,
  shouldTrackAnchorNavigation,
} from "@/lib/motionPresets";

/**
 * Global ~2px Bottle Green top navigation progress bar for Next.js App Router.
 *
 * - Only appears when a route transition takes noticeable time (> 120ms)
 * - Uses GPU-only transform: scaleX() with zero layout shift
 * - Never displays fake percentage text or fullscreen overlays
 * - Completes smoothly on route settlement and cleans up on errors/tab hide
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const activeRef = useRef(false);
  const delayTimerRef = useRef<number | null>(null);
  const trickleTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const failsafeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (failsafeTimerRef.current !== null) {
      window.clearTimeout(failsafeTimerRef.current);
      failsafeTimerRef.current = null;
    }
  }, []);

  const completeNavigation = useCallback(() => {
    clearTimers();
    if (!activeRef.current) return;
    activeRef.current = false;

    setProgress(1);
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 200);
  }, [clearTimers]);

  const startNavigation = useCallback(() => {
    if (activeRef.current) return;
    clearTimers();
    activeRef.current = true;

    // Wait briefly so cached/instant route transitions never flash a bar
    delayTimerRef.current = window.setTimeout(() => {
      if (!activeRef.current || document.hidden) return;
      setVisible(true);
      setProgress(0.22);

      trickleTimerRef.current = window.setInterval(() => {
        if (document.hidden) return;
        setProgress((prev) => {
          if (prev >= 0.86) return prev;
          const step = (0.88 - prev) * 0.18;
          return Math.min(0.86, prev + Math.max(0.02, step));
        });
      }, 260);
    }, MOTION_DURATIONS.navProgressDelayMs);

    // Failsafe cleanup in case navigation errors or gets aborted
    failsafeTimerRef.current = window.setTimeout(() => {
      completeNavigation();
    }, MOTION_DURATIONS.navProgressTimeoutMs);
  }, [clearTimers, completeNavigation]);

  // Complete progress bar whenever the App Router route settles
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      completeNavigation();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [routeKey, completeNavigation]);

  // Intercept internal link clicks & browser history transitions
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;

      const shouldTrack = shouldTrackAnchorNavigation({
        href: anchor.getAttribute("href"),
        currentPathname: window.location.pathname,
        currentSearch: window.location.search,
        target: anchor.getAttribute("target"),
        download: anchor.hasAttribute("download"),
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        button: event.button,
        origin: window.location.origin,
      });

      if (shouldTrack) {
        startNavigation();
      }
    };

    const handlePopState = () => {
      startNavigation();
    };

    const handleVisibility = () => {
      if (document.hidden && activeRef.current) {
        completeNavigation();
      }
    };

    document.addEventListener("click", handleClick, { capture: true });
    window.addEventListener("popstate", handlePopState);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("click", handleClick, { capture: true });
      window.removeEventListener("popstate", handlePopState);
      document.removeEventListener("visibilitychange", handleVisibility);
      clearTimers();
    };
  }, [startNavigation, completeNavigation, clearTimers]);

  if (!visible) return null;

  return (
    <div
      role="progressbar"
      aria-label="Page loading"
      aria-busy="true"
      data-testid="dekoy-nav-progress"
      className="pointer-events-none fixed inset-x-0 top-0 z-[75] h-[2px] overflow-hidden bg-transparent"
    >
      <div
        className="h-full w-full origin-left bg-bottle transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
        style={{
          transform: `scaleX(${progress})`,
        }}
      />
    </div>
  );
}
