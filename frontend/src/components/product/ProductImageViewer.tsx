"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  clampPanOffset,
  computeCursorFollowPan,
  computeDetailZoomScale,
  computeFittedImageSize,
  computeFocalZoomTransform,
  computeMaxZoom,
  computeSharedRectTransform,
  dampValue,
  resolveViewerImageUrls,
  type RectLike,
  type SharedElementFlip,
  type ZoomTransform,
} from "@/lib/productZoomMath";
import { cn } from "@/lib/utils";
import type { ProductImageDTO } from "@/types/storefront";

const CALM_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const OPEN_DURATION = 0.4;
const CLOSE_DURATION = 0.35;
const BACKDROP_OPEN_DURATION = 0.32;
const BACKDROP_CLOSE_DURATION = 0.28;
const ZOOM_TRANSITION_MS = 280;
const CURSOR_DAMP_LAMBDA = 10;

interface StageMotionCustom {
  enter: SharedElementFlip;
  exit: SharedElementFlip;
  reduced: boolean;
}

const sharedStageVariants: Variants = {
  initial: (c: StageMotionCustom) =>
    c.reduced
      ? { opacity: 0 }
      : {
          x: c.enter.x,
          y: c.enter.y,
          scale: c.enter.scale,
          borderRadius: c.enter.borderRadius,
          opacity: c.enter.canAnimateFromOrigin ? 1 : 0,
        },
  animate: (c: StageMotionCustom) =>
    c.reduced
      ? {
          opacity: 1,
          transition: { duration: 0.14, ease: CALM_EASE },
        }
      : {
          x: 0,
          y: 0,
          scale: 1,
          borderRadius: 0,
          opacity: 1,
          transition: { duration: OPEN_DURATION, ease: CALM_EASE },
        },
  exit: (c: StageMotionCustom) =>
    c.reduced
      ? {
          opacity: 0,
          transition: { duration: 0.14, ease: CALM_EASE },
        }
      : c.exit.canAnimateFromOrigin
        ? {
            x: c.exit.x,
            y: c.exit.y,
            scale: c.exit.scale,
            borderRadius: c.exit.borderRadius,
            opacity: 1,
            transition: { duration: CLOSE_DURATION, ease: CALM_EASE },
          }
        : {
            scale: 0.94,
            opacity: 0,
            transition: { duration: CLOSE_DURATION, ease: CALM_EASE },
          },
};

export interface ProductImageViewerProps {
  open: boolean;
  onClose: () => void;
  onExitComplete?: () => void;
  images: ProductImageDTO[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  productName: string;
  initialOriginRect: RectLike | null;
  getOriginRect?: () => RectLike | null;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

interface PointerPoint {
  x: number;
  y: number;
}

export function ProductImageViewer({
  open,
  onClose,
  onExitComplete,
  images,
  activeIndex,
  onIndexChange,
  productName,
  initialOriginRect,
  getOriginRect,
  returnFocusRef,
}: ProductImageViewerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  const safeIndex =
    images.length > 0
      ? ((activeIndex % images.length) + images.length) % images.length
      : 0;
  const currentImage = images[safeIndex] ?? images[0] ?? null;
  const hasMultiple = images.length > 1;

  // Per-image high-res overlay & natural resolution cache
  const [loadedHighResMap, setLoadedHighResMap] = useState<Record<string, string>>({});
  const [naturalDimsMap, setNaturalDimsMap] = useState<
    Record<string, { w: number; h: number }>
  >({});
  const [stageSize, setStageSize] = useState<{
    w: number;
    h: number;
    top: number;
    left: number;
  }>({ w: 0, h: 0, top: 0, left: 0 });

  // Minimal UI state (never updated during cursor pan or drag frames)
  const [displayScale, setDisplayScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [slideDirection, setSlideDirection] = useState(0);
  const [hasSwitchedImage, setHasSwitchedImage] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [exitOriginRect, setExitOriginRect] = useState<RectLike | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageFrameRef = useRef<HTMLDivElement | null>(null);
  const transformLayerRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  // High-frequency 60 FPS motion refs (zero React re-renders during pan/pinch/drag)
  const transformRef = useRef<ZoomTransform>({ scale: 1, x: 0, y: 0 });
  const targetPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const cursorFollowActiveRef = useRef(false);
  const zoomTransitionUntilRef = useRef(0);
  const dampRafRef = useRef<number | null>(null);
  const dampLastTimeRef = useRef<number>(0);
  const singleFrameRafRef = useRef<number | null>(null);

  // Gesture state refs
  const activePointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const dragModeRef = useRef<"none" | "pan" | "swipe" | "pinch">("none");
  const dragStartRef = useRef<{
    x: number;
    y: number;
    originX: number;
    originY: number;
    time: number;
  }>({ x: 0, y: 0, originX: 0, originY: 0, time: 0 });
  const swipeOffsetRef = useRef(0);
  const pinchStartRef = useRef<{
    dist: number;
    scale: number;
    x: number;
    y: number;
    midX: number;
    midY: number;
  } | null>(null);
  const movedDuringPointerRef = useRef(false);

  // Mount portal on client only
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const currentUrls = useMemo(
    () => (currentImage ? resolveViewerImageUrls(currentImage.publicId) : null),
    [currentImage]
  );

  const currentNaturalDims = useMemo(
    () =>
      currentImage
        ? naturalDimsMap[currentImage.publicId] ?? { w: 0, h: 0 }
        : { w: 0, h: 0 },
    [currentImage, naturalDimsMap]
  );

  // True fullscreen stage metrics (maximal viewing area, zero heavy headers/toolbars)
  const effectiveStage = useMemo(() => {
    if (stageSize.w > 0 && stageSize.h > 0) {
      return stageSize;
    }
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const padX = vw >= 640 ? 40 : 24;
    const padY = vw >= 640 ? 40 : 24;
    return {
      w: Math.max(200, vw - padX),
      h: Math.max(200, vh - padY),
      top: padY / 2,
      left: padX / 2,
    };
  }, [stageSize]);

  const fittedSize = useMemo(
    () =>
      computeFittedImageSize(
        currentNaturalDims.w,
        currentNaturalDims.h,
        effectiveStage.w,
        effectiveStage.h
      ),
    [currentNaturalDims.w, currentNaturalDims.h, effectiveStage.w, effectiveStage.h]
  );

  const maxZoom = useMemo(
    () =>
      computeMaxZoom({
        naturalWidth: currentNaturalDims.w,
        naturalHeight: currentNaturalDims.h,
        renderedWidth: fittedSize.width,
        renderedHeight: fittedSize.height,
        absoluteMax: 3,
      }),
    [currentNaturalDims.w, currentNaturalDims.h, fittedSize.width, fittedSize.height]
  );

  const detailZoomScale = useMemo(() => computeDetailZoomScale(maxZoom, 2.35), [maxZoom]);

  const stopDampLoop = useCallback(() => {
    if (dampRafRef.current !== null) {
      window.cancelAnimationFrame(dampRafRef.current);
      dampRafRef.current = null;
    }
  }, []);

  const applyTransformDom = useCallback(
    (next: ZoomTransform, animate: boolean, swipeDx = 0) => {
      transformRef.current = next;
      const el = transformLayerRef.current;
      if (!el) return;
      el.style.transition =
        animate && !prefersReducedMotion
          ? `transform ${ZOOM_TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
          : "none";
      el.style.transform = `translate3d(${next.x + swipeDx}px, ${next.y}px, 0) scale(${next.scale})`;
    },
    [prefersReducedMotion]
  );

  const scheduleSingleTransformDom = useCallback(
    (next: ZoomTransform, swipeDx = 0) => {
      transformRef.current = next;
      if (singleFrameRafRef.current !== null) {
        window.cancelAnimationFrame(singleFrameRafRef.current);
      }
      singleFrameRafRef.current = window.requestAnimationFrame(() => {
        singleFrameRafRef.current = null;
        const el = transformLayerRef.current;
        if (!el) return;
        el.style.transition = "none";
        el.style.transform = `translate3d(${next.x + swipeDx}px, ${next.y}px, 0) scale(${next.scale})`;
      });
    },
    []
  );

  const syncScaleLabel = useCallback((scale: number) => {
    const rounded = Math.round(scale * 100) / 100;
    setDisplayScale((prev) => (Math.abs(prev - rounded) > 0.01 ? rounded : prev));
  }, []);

  // Smooth frame-rate-independent damped cursor-following pan loop
  const startDampLoop = useCallback(() => {
    if (dampRafRef.current !== null) return;
    dampLastTimeRef.current = performance.now();

    const step = (now: number) => {
      if (!cursorFollowActiveRef.current || transformRef.current.scale <= 1.02) {
        dampRafRef.current = null;
        return;
      }

      // Wait until the initial click-to-zoom CSS ease completes so transitions never fight
      if (now < zoomTransitionUntilRef.current) {
        dampLastTimeRef.current = now;
        dampRafRef.current = window.requestAnimationFrame(step);
        return;
      }

      const dt = (now - dampLastTimeRef.current) / 1000;
      dampLastTimeRef.current = now;

      const cur = transformRef.current;
      const target = targetPanRef.current;
      const nextX = prefersReducedMotion
        ? target.x
        : dampValue(cur.x, target.x, CURSOR_DAMP_LAMBDA, dt);
      const nextY = prefersReducedMotion
        ? target.y
        : dampValue(cur.y, target.y, CURSOR_DAMP_LAMBDA, dt);

      applyTransformDom({ scale: cur.scale, x: nextX, y: nextY }, false, 0);

      if (Math.abs(nextX - target.x) > 0.1 || Math.abs(nextY - target.y) > 0.1) {
        dampRafRef.current = window.requestAnimationFrame(step);
      } else {
        dampRafRef.current = null;
      }
    };

    dampRafRef.current = window.requestAnimationFrame(step);
  }, [applyTransformDom, prefersReducedMotion]);

  const resetZoom = useCallback(
    (animate = true) => {
      stopDampLoop();
      cursorFollowActiveRef.current = false;
      swipeOffsetRef.current = 0;
      targetPanRef.current = { x: 0, y: 0 };
      zoomTransitionUntilRef.current = animate && !prefersReducedMotion
        ? performance.now() + ZOOM_TRANSITION_MS
        : 0;
      applyTransformDom({ scale: 1, x: 0, y: 0 }, animate, 0);
      syncScaleLabel(1);
    },
    [applyTransformDom, prefersReducedMotion, stopDampLoop, syncScaleLabel]
  );

  // Measure true fullscreen viewport stage responsively
  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const padL = parseFloat(style.paddingLeft) || 0;
      const padR = parseFloat(style.paddingRight) || 0;
      const padT = parseFloat(style.paddingTop) || 0;
      const padB = parseFloat(style.paddingBottom) || 0;
      setStageSize({
        w: Math.max(120, rect.width - padL - padR),
        h: Math.max(120, rect.height - padT - padB),
        top: rect.top + padT,
        left: rect.left + padL,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [open]);

  // Reset zoom whenever opening or switching image
  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      resetZoom(false);
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, safeIndex, resetZoom]);

  // Clean up all RAF handles on unmount
  useEffect(() => {
    return () => {
      stopDampLoop();
      if (singleFrameRafRef.current !== null) {
        window.cancelAnimationFrame(singleFrameRafRef.current);
      }
    };
  }, [stopDampLoop]);

  // Progressive high-res loading for current + immediate neighbor images only
  useEffect(() => {
    if (!open || !currentImage || !currentUrls) return;
    let cancelled = false;

    const preloadOne = (publicId: string, highResUrl: string) => {
      const img = new window.Image();
      img.decoding = "async";
      img.src = highResUrl;
      const onReady = () => {
        if (cancelled) return;
        setLoadedHighResMap((prev) =>
          prev[publicId] === highResUrl ? prev : { ...prev, [publicId]: highResUrl }
        );
      };
      img.onload = () => {
        if (typeof img.decode === "function") {
          img.decode().then(onReady).catch(onReady);
        } else {
          onReady();
        }
      };
    };

    if (currentUrls.highResUrl !== currentUrls.previewUrl) {
      preloadOne(currentImage.publicId, currentUrls.highResUrl);
    }

    if (images.length > 1) {
      const neighbors = [
        (safeIndex + 1) % images.length,
        (safeIndex - 1 + images.length) % images.length,
      ];
      const seen = new Set<string>([currentImage.publicId]);
      neighbors.forEach((idx) => {
        const neighbor = images[idx];
        if (!neighbor || seen.has(neighbor.publicId)) return;
        seen.add(neighbor.publicId);
        preloadOne(neighbor.publicId, resolveViewerImageUrls(neighbor.publicId).highResUrl);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [open, currentImage, currentUrls, images, safeIndex]);

  // Background scroll lock preserving exact scroll position & zero horizontal jump
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const body = document.body;
    const scrollbarWidth = window.innerWidth - html.clientWidth;

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPaddingRight = body.style.paddingRight;
    const prevBodyTouchAction = body.style.touchAction;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.touchAction = "none";
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPaddingRight;
      body.style.touchAction = prevBodyTouchAction;
    };
  }, [open]);

  // Focus management & restoration
  useEffect(() => {
    if (open) {
      previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
      const id = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(id);
    }
    const target = returnFocusRef?.current ?? previouslyFocusedRef.current;
    if (target && typeof target.focus === "function") {
      window.requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
      });
    }
  }, [open, returnFocusRef]);

  const goToIndex = useCallback(
    (nextIdx: number, direction: number) => {
      if (images.length <= 1) return;
      const wrapped = ((nextIdx % images.length) + images.length) % images.length;
      if (wrapped === safeIndex) return;
      stopDampLoop();
      cursorFollowActiveRef.current = false;
      setSlideDirection(direction);
      setHasSwitchedImage(true);
      onIndexChange(wrapped);
      setLiveAnnouncement(`Image ${wrapped + 1} of ${images.length}`);
    },
    [images.length, safeIndex, onIndexChange, stopDampLoop]
  );

  const goPrev = useCallback(() => goToIndex(safeIndex - 1, -1), [goToIndex, safeIndex]);
  const goNext = useCallback(() => goToIndex(safeIndex + 1, 1), [goToIndex, safeIndex]);

  const requestClose = useCallback(() => {
    stopDampLoop();
    cursorFollowActiveRef.current = false;
    const liveRect = getOriginRect ? getOriginRect() : initialOriginRect;
    setExitOriginRect(liveRect);
    setHasSwitchedImage(false);
    resetZoom(false);
    onClose();
  }, [getOriginRect, initialOriginRect, onClose, resetZoom, stopDampLoop]);

  // Click-to-zoom toggle (1x <-> 2.35x resolution-capped, focused on clicked location)
  const toggleClickZoom = useCallback(
    (clientX: number, clientY: number, enableCursorFollow: boolean) => {
      if (transformRef.current.scale > 1.04) {
        resetZoom(true);
        setLiveAnnouncement("Zoomed out to normal fullscreen view");
        return;
      }

      const stageEl = stageRef.current;
      const rect = stageEl?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
        width: window.innerWidth,
        height: window.innerHeight,
      };

      // Use cursor-follow mapping on mouse so moving the cursor immediately afterward has ZERO jump;
      // use exact focal-point zoom on touch taps
      const nextPos = enableCursorFollow
        ? computeCursorFollowPan({
            clientX,
            clientY,
            scale: detailZoomScale,
            renderedWidth: fittedSize.width,
            renderedHeight: fittedSize.height,
            stageRect: rect,
          })
        : computeFocalZoomTransform({
            currentScale: 1,
            nextScale: detailZoomScale,
            currentX: 0,
            currentY: 0,
            focalClientX: clientX,
            focalClientY: clientY,
            stageRect: rect,
            renderedWidth: fittedSize.width,
            renderedHeight: fittedSize.height,
            maxZoom,
          });

      targetPanRef.current = { x: nextPos.x, y: nextPos.y };
      cursorFollowActiveRef.current = enableCursorFollow;
      zoomTransitionUntilRef.current = prefersReducedMotion
        ? 0
        : performance.now() + ZOOM_TRANSITION_MS;

      applyTransformDom(
        { scale: detailZoomScale, x: nextPos.x, y: nextPos.y },
        true,
        0
      );
      syncScaleLabel(detailZoomScale);
      setLiveAnnouncement(
        `Zoomed in to ${Math.round(detailZoomScale * 100)} percent`
      );
    },
    [
      applyTransformDom,
      detailZoomScale,
      fittedSize.height,
      fittedSize.width,
      maxZoom,
      prefersReducedMotion,
      resetZoom,
      syncScaleLabel,
    ]
  );

  // Keyboard navigation, Escape dismissal, and focus trap
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key === "ArrowLeft" && hasMultiple) {
        e.preventDefault();
        goPrev();
        return;
      }
      if (e.key === "ArrowRight" && hasMultiple) {
        e.preventDefault();
        goNext();
        return;
      }
      if (e.key === "Tab") {
        const container = dialogRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !container.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !container.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, hasMultiple, goPrev, goNext, requestClose]);

  // Non-passive wheel zoom (blocks underlying page scroll while viewer is open)
  useEffect(() => {
    if (!open) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      stopDampLoop();
      cursorFollowActiveRef.current = false;
      zoomTransitionUntilRef.current = 0;

      const rect = stageEl.getBoundingClientRect();
      const cur = transformRef.current;
      const clampedDelta = Math.max(-160, Math.min(160, e.deltaY));
      const factor = Math.exp(-clampedDelta * 0.0022);

      const next = computeFocalZoomTransform({
        currentScale: cur.scale,
        nextScale: cur.scale * factor,
        currentX: cur.x,
        currentY: cur.y,
        focalClientX: e.clientX,
        focalClientY: e.clientY,
        stageRect: rect,
        renderedWidth: fittedSize.width,
        renderedHeight: fittedSize.height,
        maxZoom,
      });

      targetPanRef.current = { x: next.x, y: next.y };
      scheduleSingleTransformDom(next, 0);
      syncScaleLabel(next.scale);
    };

    stageEl.addEventListener("wheel", handleWheel, { passive: false });
    return () => stageEl.removeEventListener("wheel", handleWheel);
  }, [
    open,
    fittedSize.width,
    fittedSize.height,
    maxZoom,
    scheduleSingleTransformDom,
    stopDampLoop,
    syncScaleLabel,
  ]);

  // Unified Pointer Events: click-to-zoom, damped cursor-follow pan, drag-pan, pinch, swipe
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      stopDampLoop();
      cursorFollowActiveRef.current = false;
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      dragModeRef.current = "pinch";
      swipeOffsetRef.current = 0;
      setIsDragging(true);
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        scale: transformRef.current.scale,
        x: transformRef.current.x,
        y: transformRef.current.y,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      return;
    }

    if (activePointersRef.current.size === 1) {
      movedDuringPointerRef.current = false;
      swipeOffsetRef.current = 0;
      const zoomed = transformRef.current.scale > 1.04;
      dragModeRef.current = zoomed ? "pan" : hasMultiple ? "swipe" : "none";
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        originX: transformRef.current.x,
        originY: transformRef.current.y,
        time: Date.now(),
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();

    // 1) Passive hover cursor-follow panning while zoomed on desktop mouse
    if (
      activePointersRef.current.size === 0 &&
      e.pointerType === "mouse" &&
      transformRef.current.scale > 1.04
    ) {
      const nextTarget = computeCursorFollowPan({
        clientX: e.clientX,
        clientY: e.clientY,
        scale: transformRef.current.scale,
        renderedWidth: fittedSize.width,
        renderedHeight: fittedSize.height,
        stageRect: rect,
      });
      targetPanRef.current = nextTarget;
      cursorFollowActiveRef.current = true;
      startDampLoop();
      return;
    }

    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2) Two-finger mobile pinch-to-zoom + midpoint pan
    if (
      dragModeRef.current === "pinch" &&
      activePointersRef.current.size >= 2 &&
      pinchStartRef.current
    ) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const start = pinchStartRef.current;

      const focalNext = computeFocalZoomTransform({
        currentScale: start.scale,
        nextScale: start.scale * (dist / start.dist),
        currentX: start.x,
        currentY: start.y,
        focalClientX: start.midX,
        focalClientY: start.midY,
        stageRect: rect,
        renderedWidth: fittedSize.width,
        renderedHeight: fittedSize.height,
        maxZoom,
      });

      const panAdjusted = clampPanOffset({
        x: focalNext.x + (midX - start.midX),
        y: focalNext.y + (midY - start.midY),
        scale: focalNext.scale,
        renderedWidth: fittedSize.width,
        renderedHeight: fittedSize.height,
        stageWidth: rect.width,
        stageHeight: rect.height,
      });

      movedDuringPointerRef.current = true;
      targetPanRef.current = { x: panAdjusted.x, y: panAdjusted.y };
      scheduleSingleTransformDom(
        { scale: focalNext.scale, x: panAdjusted.x, y: panAdjusted.y },
        0
      );
      syncScaleLabel(focalNext.scale);
      return;
    }

    // 3) Single-pointer drag: pan when zoomed, or swipe between images at 1x
    if (activePointersRef.current.size === 1) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        movedDuringPointerRef.current = true;
        if (dragModeRef.current === "pan") {
          stopDampLoop();
          cursorFollowActiveRef.current = false;
          zoomTransitionUntilRef.current = 0;
          setIsDragging(true);
        }
      }

      if (dragModeRef.current === "pan" && movedDuringPointerRef.current) {
        const clamped = clampPanOffset({
          x: dragStartRef.current.originX + dx,
          y: dragStartRef.current.originY + dy,
          scale: transformRef.current.scale,
          renderedWidth: fittedSize.width,
          renderedHeight: fittedSize.height,
          stageWidth: rect.width,
          stageHeight: rect.height,
        });
        targetPanRef.current = clamped;
        scheduleSingleTransformDom(
          { ...transformRef.current, x: clamped.x, y: clamped.y },
          0
        );
      } else if (
        dragModeRef.current === "swipe" &&
        hasMultiple &&
        (Math.abs(dx) > Math.abs(dy) * 0.9 || Math.abs(swipeOffsetRef.current) > 0)
      ) {
        swipeOffsetRef.current = dx * 0.85;
        scheduleSingleTransformDom(transformRef.current, swipeOffsetRef.current);
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointersRef.current.delete(e.pointerId);

    // Smoothly transition 2-finger pinch -> 1-finger pan without jumping
    if (dragModeRef.current === "pinch" && activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      pinchStartRef.current = null;
      dragModeRef.current = transformRef.current.scale > 1.04 ? "pan" : "none";
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        originX: transformRef.current.x,
        originY: transformRef.current.y,
        time: Date.now(),
      };
      return;
    }

    if (activePointersRef.current.size === 0) {
      const prevMode = dragModeRef.current;
      const wasMoved = movedDuringPointerRef.current;
      dragModeRef.current = "none";
      pinchStartRef.current = null;
      setIsDragging(false);

      // Complete horizontal swipe navigation at 1x
      if (prevMode === "swipe" && hasMultiple && Math.abs(swipeOffsetRef.current) > 0) {
        const dx = swipeOffsetRef.current;
        const elapsed = Math.max(1, Date.now() - dragStartRef.current.time);
        const velocity = Math.abs(dx) / elapsed;
        swipeOffsetRef.current = 0;

        if (Math.abs(dx) > 54 || (velocity > 0.35 && Math.abs(dx) > 22)) {
          applyTransformDom({ scale: 1, x: 0, y: 0 }, false, 0);
          if (dx < 0) goNext();
          else goPrev();
          return;
        }
        applyTransformDom({ scale: 1, x: 0, y: 0 }, true, 0);
        return;
      }

      // Snap near-1x pinch back to 1x
      if (prevMode === "pinch" && transformRef.current.scale < 1.06) {
        resetZoom(true);
        return;
      }

      // Clean single-click / tap interaction (no drag or swipe occurred)
      if (!wasMoved && e.type === "pointerup") {
        const frameEl = imageFrameRef.current;
        const clickedInsideImage = (() => {
          if (!frameEl) return true;
          const r = frameEl.getBoundingClientRect();
          return (
            e.clientX >= r.left &&
            e.clientX <= r.right &&
            e.clientY >= r.top &&
            e.clientY <= r.bottom
          );
        })();

        if (clickedInsideImage || transformRef.current.scale > 1.04) {
          toggleClickZoom(e.clientX, e.clientY, e.pointerType === "mouse");
        } else {
          // Clicking empty off-white margin outside the image at 1x closes seamlessly
          requestClose();
        }
      }
    }
  };

  // Shared-element FLIP coordinates for open & close
  const targetStageRect: RectLike = useMemo(() => {
    const w = fittedSize.width;
    const h = fittedSize.height;
    return {
      left: effectiveStage.left + (effectiveStage.w - w) / 2,
      top: effectiveStage.top + (effectiveStage.h - h) / 2,
      width: w,
      height: h,
    };
  }, [
    fittedSize.width,
    fittedSize.height,
    effectiveStage.left,
    effectiveStage.top,
    effectiveStage.w,
    effectiveStage.h,
  ]);

  const enterFlip: SharedElementFlip = useMemo(() => {
    if (typeof window === "undefined" || prefersReducedMotion) {
      return { canAnimateFromOrigin: false, x: 0, y: 0, scale: 1, borderRadius: 0 };
    }
    return computeSharedRectTransform(
      initialOriginRect,
      targetStageRect,
      window.innerWidth,
      window.innerHeight
    );
  }, [initialOriginRect, targetStageRect, prefersReducedMotion]);

  const exitFlip: SharedElementFlip = useMemo(() => {
    if (typeof window === "undefined" || prefersReducedMotion) {
      return { canAnimateFromOrigin: false, x: 0, y: 0, scale: 1, borderRadius: 0 };
    }
    return computeSharedRectTransform(
      exitOriginRect ?? initialOriginRect,
      targetStageRect,
      window.innerWidth,
      window.innerHeight
    );
  }, [exitOriginRect, initialOriginRect, targetStageRect, prefersReducedMotion]);

  if (!mounted || !currentImage || !currentUrls) return null;

  const isZoomed = displayScale > 1.04;
  const highResLoadedUrl = loadedHighResMap[currentImage.publicId];
  const showHighResOverlay =
    Boolean(highResLoadedUrl) && highResLoadedUrl !== currentUrls.previewUrl;

  const motionCustom: StageMotionCustom = {
    enter: enterFlip,
    exit: exitFlip,
    reduced: Boolean(prefersReducedMotion),
  };

  return createPortal(
    <AnimatePresence custom={motionCustom} onExitComplete={onExitComplete}>
      {open && (
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} fullscreen image viewer`}
          data-testid="pdp-fullscreen-viewer"
          data-zoom-scale={displayScale.toFixed(2)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: prefersReducedMotion
              ? 0.14
              : open
                ? BACKDROP_OPEN_DURATION
                : BACKDROP_CLOSE_DURATION,
            ease: CALM_EASE,
          }}
          className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#FAF9F6] text-charcoal select-none"
        >
          {/* Accessible live status for screen readers */}
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {liveAnnouncement}
          </span>

          {/* Minimal Floating Close Icon (Top-Right, Safe-Area Aware) */}
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Close image viewer"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              requestClose();
            }}
            className="fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] z-30 flex size-11 items-center justify-center rounded-full border border-charcoal/10 bg-white/88 text-charcoal transition-colors duration-[160ms] hover:border-charcoal/25 hover:bg-white sm:top-5 sm:right-5"
          >
            <X className="size-5" strokeWidth={1.75} />
          </button>

          {/* True Fullscreen Centered Image Canvas */}
          <div
            ref={stageRef}
            data-testid="viewer-stage"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            className={cn(
              "relative flex h-full w-full items-center justify-center overflow-hidden p-3 sm:p-5 touch-none",
              isZoomed
                ? isDragging
                  ? "cursor-grabbing"
                  : "cursor-zoom-out"
                : "cursor-zoom-in"
            )}
          >
            {/* Shared-Element FLIP Expansion Container */}
            <motion.div
              ref={imageFrameRef}
              variants={sharedStageVariants}
              custom={motionCustom}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{
                width: fittedSize.width,
                height: fittedSize.height,
              }}
              className="relative flex items-center justify-center overflow-visible will-change-transform"
            >
              {/* 60 FPS GPU Transform Layer (Click-to-Zoom, Cursor Pan, Pinch, Swipe) */}
              <div
                ref={transformLayerRef}
                data-testid="viewer-transform-layer"
                className="relative h-full w-full origin-center will-change-transform"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentImage.publicId}
                    initial={
                      !hasSwitchedImage || prefersReducedMotion
                        ? { opacity: 1, x: 0 }
                        : { opacity: 0, x: slideDirection >= 0 ? 16 : -16 }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: slideDirection >= 0 ? -16 : 16 }
                    }
                    transition={{
                      duration: prefersReducedMotion ? 0.12 : 0.2,
                      ease: CALM_EASE,
                    }}
                    className="relative h-full w-full"
                  >
                    {/* Immediate gallery-cached image for zero-flash expansion */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentUrls.previewUrl}
                      alt={currentImage.alt || productName}
                      draggable={false}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                          const key = currentImage.publicId;
                          setNaturalDimsMap((prev) => {
                            const existing = prev[key];
                            if (
                              existing &&
                              existing.w >= img.naturalWidth &&
                              existing.h >= img.naturalHeight
                            ) {
                              return prev;
                            }
                            return {
                              ...prev,
                              [key]: { w: img.naturalWidth, h: img.naturalHeight },
                            };
                          });
                        }
                      }}
                      className="pointer-events-none h-full w-full object-contain select-none"
                    />

                    {/* Seamless high-res Cloudinary overlay once loaded */}
                    {showHighResOverlay && highResLoadedUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={highResLoadedUrl}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        onLoad={(e) => {
                          const img = e.currentTarget;
                          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                            const key = currentImage.publicId;
                            setNaturalDimsMap((prev) => ({
                              ...prev,
                              [key]: { w: img.naturalWidth, h: img.naturalHeight },
                            }));
                          }
                        }}
                        className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Minimal Floating Edge Prev / Next Arrows (Hidden when single image) */}
            {hasMultiple && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  className="fixed top-1/2 left-[max(0.75rem,env(safe-area-inset-left))] z-30 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/10 bg-white/85 text-charcoal transition-colors duration-[160ms] hover:border-charcoal/25 hover:bg-white sm:left-5"
                >
                  <ChevronLeft className="size-5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  className="fixed top-1/2 right-[max(0.75rem,env(safe-area-inset-right))] z-30 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/10 bg-white/85 text-charcoal transition-colors duration-[160ms] hover:border-charcoal/25 hover:bg-white sm:right-5"
                >
                  <ChevronRight className="size-5" strokeWidth={1.75} />
                </button>
              </>
            )}

            {/* Discreet Image Counter (Hidden when single image) */}
            {hasMultiple && (
              <div
                data-testid="viewer-counter"
                className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 rounded-full border border-charcoal/8 bg-white/82 px-3 py-1 text-xs font-medium tracking-wide text-charcoal/75 tabular-nums sm:bottom-5"
              >
                {safeIndex + 1} / {images.length}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
