import { buildImageUrl } from "@/lib/imageLoader";

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FittedSize {
  width: number;
  height: number;
}

export interface PanOffset {
  x: number;
  y: number;
}

export interface ZoomTransform {
  scale: number;
  x: number;
  y: number;
}

export interface SharedElementFlip {
  canAnimateFromOrigin: boolean;
  x: number;
  y: number;
  scale: number;
  borderRadius: number;
}

export interface ViewerImageUrls {
  previewUrl: string;
  highResUrl: string;
  thumbUrl: string;
}

/**
 * Computes the rendered CSS width & height of an object-contain image
 * inside a stage box without stretching or cropping.
 */
export function computeFittedImageSize(
  naturalWidth: number,
  naturalHeight: number,
  stageWidth: number,
  stageHeight: number
): FittedSize {
  const safeStageW = Math.max(1, stageWidth);
  const safeStageH = Math.max(1, stageHeight);
  const aspect =
    naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 3 / 4;
  const stageAspect = safeStageW / safeStageH;

  if (aspect > stageAspect) {
    return {
      width: safeStageW,
      height: safeStageW / aspect,
    };
  }

  return {
    width: safeStageH * aspect,
    height: safeStageH,
  };
}

/**
 * Computes the maximum safe zoom multiplier (up to 3x) based on the image's
 * actual pixel resolution relative to its rendered stage size, preventing
 * excessive upscaling of low-resolution originals.
 */
export function computeMaxZoom({
  naturalWidth,
  naturalHeight,
  renderedWidth,
  renderedHeight,
  absoluteMax = 3,
}: {
  naturalWidth: number;
  naturalHeight: number;
  renderedWidth: number;
  renderedHeight: number;
  absoluteMax?: number;
}): number {
  if (
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    renderedWidth <= 0 ||
    renderedHeight <= 0
  ) {
    return 2.5;
  }

  const longestSide = Math.max(naturalWidth, naturalHeight);
  const nativeRatio = Math.min(
    naturalWidth / renderedWidth,
    naturalHeight / renderedHeight
  );

  // Allow crisp fabric inspection up to ~1.4x native CSS pixel ratio
  const qualityAllowance = 1.4;
  const rawMax = nativeRatio * qualityAllowance;

  if (longestSide < 480) {
    return Math.min(1.5, Math.max(1.25, Math.round(rawMax * 10) / 10));
  }

  const clamped = Math.min(absoluteMax, Math.max(1.75, rawMax));
  return Math.round(clamped * 10) / 10;
}

/**
 * Returns the ideal single-click detail zoom scale (2x to 2.5x),
 * strictly bounded by the resolution-aware maxZoom.
 */
export function computeDetailZoomScale(maxZoom: number, preferred = 2.35): number {
  const safeMax = Math.max(1.25, maxZoom);
  return Math.round(Math.min(safeMax, Math.max(1.25, preferred)) * 100) / 100;
}

/**
 * Maps cursor position inside the fullscreen stage to a smooth, boundary-clamped
 * pan target so moving the mouse explores the entire zoomed garment with zero
 * blank margins and zero jumps between initial click-to-zoom and cursor panning.
 */
export function computeCursorFollowPan({
  clientX,
  clientY,
  scale,
  renderedWidth,
  renderedHeight,
  stageRect,
  edgeMarginRatio = 0.08,
}: {
  clientX: number;
  clientY: number;
  scale: number;
  renderedWidth: number;
  renderedHeight: number;
  stageRect: RectLike;
  edgeMarginRatio?: number;
}): PanOffset {
  if (scale <= 1.005 || stageRect.width <= 0 || stageRect.height <= 0) {
    return { x: 0, y: 0 };
  }

  const maxX = Math.max(0, (renderedWidth * scale - stageRect.width) / 2);
  const maxY = Math.max(0, (renderedHeight * scale - stageRect.height) / 2);

  if (maxX === 0 && maxY === 0) {
    return { x: 0, y: 0 };
  }

  const marginX = stageRect.width * edgeMarginRatio;
  const marginY = stageRect.height * edgeMarginRatio;
  const usableW = Math.max(1, stageRect.width - marginX * 2);
  const usableH = Math.max(1, stageRect.height - marginY * 2);

  const normX = Math.max(
    -1,
    Math.min(1, ((clientX - (stageRect.left + marginX)) / usableW) * 2 - 1)
  );
  const normY = Math.max(
    -1,
    Math.min(1, ((clientY - (stageRect.top + marginY)) / usableH) * 2 - 1)
  );

  return {
    x: maxX > 0 ? -normX * maxX : 0,
    y: maxY > 0 ? -normY * maxY : 0,
  };
}

/**
 * Frame-rate-independent exponential damping for silky 60-144Hz cursor panning.
 */
export function dampValue(
  current: number,
  target: number,
  lambda: number,
  dtSeconds: number
): number {
  if (Math.abs(target - current) < 0.25) return target;
  const clampedDt = Math.max(0.001, Math.min(0.05, dtSeconds));
  const factor = 1 - Math.exp(-lambda * clampedDt);
  return current + (target - current) * factor;
}

/**
 * Strictly constrains pan offsets so the zoomed image never exposes
 * excessive blank areas or disappears outside the stage viewport.
 */
export function clampPanOffset({
  x,
  y,
  scale,
  renderedWidth,
  renderedHeight,
  stageWidth,
  stageHeight,
}: {
  x: number;
  y: number;
  scale: number;
  renderedWidth: number;
  renderedHeight: number;
  stageWidth: number;
  stageHeight: number;
}): PanOffset {
  if (scale <= 1.001) {
    return { x: 0, y: 0 };
  }

  const scaledW = renderedWidth * scale;
  const scaledH = renderedHeight * scale;

  const maxX = Math.max(0, (scaledW - stageWidth) / 2);
  const maxY = Math.max(0, (scaledH - stageHeight) / 2);

  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    y: Math.max(-maxY, Math.min(maxY, y)),
  };
}

/**
 * Computes the next (scale, x, y) transform anchored around a specific screen
 * focal point (mouse cursor, double-click point, or pinch midpoint), with
 * boundary clamping applied.
 */
export function computeFocalZoomTransform({
  currentScale,
  nextScale,
  currentX,
  currentY,
  focalClientX,
  focalClientY,
  stageRect,
  renderedWidth,
  renderedHeight,
  maxZoom,
}: {
  currentScale: number;
  nextScale: number;
  currentX: number;
  currentY: number;
  focalClientX: number;
  focalClientY: number;
  stageRect: RectLike;
  renderedWidth: number;
  renderedHeight: number;
  maxZoom: number;
}): ZoomTransform {
  const clampedScale = Math.max(1, Math.min(maxZoom, nextScale));
  if (clampedScale <= 1.005) {
    return { scale: 1, x: 0, y: 0 };
  }

  const safeCurrentScale = Math.max(1, currentScale);
  const ratio = clampedScale / safeCurrentScale;

  const stageCenterX = stageRect.left + stageRect.width / 2;
  const stageCenterY = stageRect.top + stageRect.height / 2;
  const dx = focalClientX - stageCenterX;
  const dy = focalClientY - stageCenterY;

  const rawX = dx - (dx - currentX) * ratio;
  const rawY = dy - (dy - currentY) * ratio;

  const clamped = clampPanOffset({
    x: rawX,
    y: rawY,
    scale: clampedScale,
    renderedWidth,
    renderedHeight,
    stageWidth: stageRect.width,
    stageHeight: stageRect.height,
  });

  return {
    scale: clampedScale,
    x: clamped.x,
    y: clamped.y,
  };
}

/**
 * Computes uniform-scale FLIP offset & scale to smoothly animate from the
 * gallery image rect into the fullscreen target rect (and back on close).
 * Falls back gracefully when the origin rect is offscreen or unavailable.
 */
export function computeSharedRectTransform(
  originRect: RectLike | null | undefined,
  targetRect: RectLike,
  viewportWidth: number,
  viewportHeight: number
): SharedElementFlip {
  if (
    !originRect ||
    originRect.width <= 10 ||
    originRect.height <= 10 ||
    targetRect.width <= 10 ||
    targetRect.height <= 10
  ) {
    return {
      canAnimateFromOrigin: false,
      x: 0,
      y: 0,
      scale: 0.94,
      borderRadius: 12,
    };
  }

  // Check if at least 15% of the origin rect is visible inside the viewport
  const visibleLeft = Math.max(0, originRect.left);
  const visibleTop = Math.max(0, originRect.top);
  const visibleRight = Math.min(viewportWidth, originRect.left + originRect.width);
  const visibleBottom = Math.min(viewportHeight, originRect.top + originRect.height);
  const visibleArea =
    Math.max(0, visibleRight - visibleLeft) * Math.max(0, visibleBottom - visibleTop);
  const totalArea = originRect.width * originRect.height;

  if (totalArea <= 0 || visibleArea / totalArea < 0.15) {
    return {
      canAnimateFromOrigin: false,
      x: 0,
      y: 0,
      scale: 0.94,
      borderRadius: 12,
    };
  }

  const originCenterX = originRect.left + originRect.width / 2;
  const originCenterY = originRect.top + originRect.height / 2;
  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  const uniformScale = Math.min(
    originRect.width / targetRect.width,
    originRect.height / targetRect.height
  );
  const safeScale = Math.max(0.12, Math.min(1, uniformScale));

  return {
    canAnimateFromOrigin: true,
    x: originCenterX - targetCenterX,
    y: originCenterY - targetCenterY,
    scale: safeScale,
    borderRadius: Math.min(28, Math.round(12 / safeScale)),
  };
}

/**
 * Resolves progressive image URLs for the fullscreen viewer:
 * - previewUrl matches the cached gallery image for instant expansion (zero flash)
 * - highResUrl requests high-detail WebP/auto up to 2400px (c_limit prevents upscaling)
 * - thumbUrl is compact for the bottom strip
 */
export function resolveViewerImageUrls(publicId: string): ViewerImageUrls {
  return {
    previewUrl: buildImageUrl(publicId, 1200, "auto"),
    highResUrl: buildImageUrl(publicId, 2400, 90),
    thumbUrl: buildImageUrl(publicId, 160, "auto"),
  };
}
