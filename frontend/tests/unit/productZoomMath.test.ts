import { describe, expect, it } from "vitest";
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
} from "@/lib/productZoomMath";

describe("productZoomMath", () => {
  describe("computeFittedImageSize", () => {
    it("fits a portrait garment image inside a wide desktop stage without stretching", () => {
      const fitted = computeFittedImageSize(1600, 2000, 1200, 800);
      expect(fitted.height).toBe(800);
      expect(fitted.width).toBeCloseTo(640, 2);
    });

    it("fits a landscape image inside a mobile portrait stage without cropping", () => {
      const fitted = computeFittedImageSize(1920, 1080, 360, 640);
      expect(fitted.width).toBe(360);
      expect(fitted.height).toBeCloseTo(202.5, 2);
    });

    it("falls back to 3:4 ratio before natural image dimensions load", () => {
      const fitted = computeFittedImageSize(0, 0, 1000, 800);
      expect(fitted.height).toBe(800);
      expect(fitted.width).toBeCloseTo(600, 2);
    });
  });

  describe("computeMaxZoom", () => {
    it("allows full 3x inspection for high-resolution studio product images", () => {
      const maxZoom = computeMaxZoom({
        naturalWidth: 1600,
        naturalHeight: 2000,
        renderedWidth: 600,
        renderedHeight: 750,
      });
      expect(maxZoom).toBe(3);
    });

    it("caps zoom conservatively for low-resolution images to avoid blurry upscaling", () => {
      const maxZoom = computeMaxZoom({
        naturalWidth: 360,
        naturalHeight: 450,
        renderedWidth: 520,
        renderedHeight: 650,
      });
      expect(maxZoom).toBeLessThanOrEqual(1.5);
      expect(maxZoom).toBeGreaterThanOrEqual(1.25);
    });

    it("scales proportionally for mid-resolution assets", () => {
      const maxZoom = computeMaxZoom({
        naturalWidth: 960,
        naturalHeight: 1200,
        renderedWidth: 600,
        renderedHeight: 750,
      });
      expect(maxZoom).toBeGreaterThanOrEqual(2);
      expect(maxZoom).toBeLessThanOrEqual(2.5);
    });
  });

  describe("clampPanOffset", () => {
    it("always centers the image at 1x zoom", () => {
      const clamped = clampPanOffset({
        x: 240,
        y: -180,
        scale: 1,
        renderedWidth: 600,
        renderedHeight: 800,
        stageWidth: 1200,
        stageHeight: 800,
      });
      expect(clamped).toEqual({ x: 0, y: 0 });
    });

    it("prevents horizontal pan when zoomed portrait width still fits inside wide stage", () => {
      // 600 * 1.5 = 900 <= 1200 stage width, so x must remain 0; height 800 * 1.5 = 1200 -> maxY = 200
      const clamped = clampPanOffset({
        x: 150,
        y: 350,
        scale: 1.5,
        renderedWidth: 600,
        renderedHeight: 800,
        stageWidth: 1200,
        stageHeight: 800,
      });
      expect(clamped.x).toBe(0);
      expect(clamped.y).toBe(200);
    });

    it("strictly constrains both axes when zoomed image overflows stage", () => {
      // 600 * 2.5 = 1500 vs 1200 -> maxX = 150; 800 * 2.5 = 2000 vs 800 -> maxY = 600
      const clamped = clampPanOffset({
        x: -400,
        y: -900,
        scale: 2.5,
        renderedWidth: 600,
        renderedHeight: 800,
        stageWidth: 1200,
        stageHeight: 800,
      });
      expect(clamped.x).toBe(-150);
      expect(clamped.y).toBe(-600);
    });
  });

  describe("computeFocalZoomTransform", () => {
    const stageRect = { left: 0, top: 0, width: 1000, height: 800 };

    it("anchors zoom around the cursor focal point within pan limits", () => {
      // Cursor 100px right and 100px below stage center; zooming 1x -> 2x shifts image by (-100, -100)
      const next = computeFocalZoomTransform({
        currentScale: 1,
        nextScale: 2,
        currentX: 0,
        currentY: 0,
        focalClientX: 600,
        focalClientY: 500,
        stageRect,
        renderedWidth: 800,
        renderedHeight: 800,
        maxZoom: 3,
      });
      expect(next.scale).toBe(2);
      expect(next.x).toBe(-100);
      expect(next.y).toBe(-100);
    });

    it("respects maxZoom cap and resets cleanly at 1x", () => {
      const capped = computeFocalZoomTransform({
        currentScale: 2,
        nextScale: 5,
        currentX: 0,
        currentY: 0,
        focalClientX: 500,
        focalClientY: 400,
        stageRect,
        renderedWidth: 800,
        renderedHeight: 800,
        maxZoom: 2.5,
      });
      expect(capped.scale).toBe(2.5);

      const reset = computeFocalZoomTransform({
        currentScale: 2,
        nextScale: 0.8,
        currentX: 90,
        currentY: -50,
        focalClientX: 500,
        focalClientY: 400,
        stageRect,
        renderedWidth: 800,
        renderedHeight: 800,
        maxZoom: 3,
      });
      expect(reset).toEqual({ scale: 1, x: 0, y: 0 });
    });
  });

  describe("computeSharedRectTransform", () => {
    it("computes uniform-scale FLIP coordinates when origin gallery image is visible", () => {
      const flip = computeSharedRectTransform(
        { left: 100, top: 120, width: 300, height: 400 },
        { left: 400, top: 100, width: 600, height: 800 },
        1440,
        900
      );
      expect(flip.canAnimateFromOrigin).toBe(true);
      expect(flip.scale).toBeCloseTo(0.5, 3);
      // originCenter = (250, 320), targetCenter = (700, 500) -> delta = (-450, -180)
      expect(flip.x).toBeCloseTo(-450, 2);
      expect(flip.y).toBeCloseTo(-180, 2);
    });

    it("falls back gracefully when origin image is scrolled out of view", () => {
      const flip = computeSharedRectTransform(
        { left: 100, top: -600, width: 300, height: 400 },
        { left: 400, top: 100, width: 600, height: 800 },
        1440,
        900
      );
      expect(flip.canAnimateFromOrigin).toBe(false);
      expect(flip.x).toBe(0);
      expect(flip.y).toBe(0);
      expect(flip.scale).toBeCloseTo(0.94, 2);
    });
  });

  describe("resolveViewerImageUrls", () => {
    it("serves responsive thumbnail and full-res studio WebP for local assets", () => {
      const urls = resolveViewerImageUrls("/images/prod-hoodie-bottle.webp");
      expect(urls.previewUrl).toBe("/images/prod-hoodie-bottle.webp");
      expect(urls.highResUrl).toBe("/images/prod-hoodie-bottle.webp");
      expect(urls.thumbUrl).toBe("/images/prod-hoodie-bottle-sm.webp");
    });

    it("builds progressive c_limit URLs for Cloudinary assets without upscaling", () => {
      const src = "https://res.cloudinary.com/dekoy/image/upload/v1700000/dekoy/products/hoodie.webp";
      const urls = resolveViewerImageUrls(src);
      expect(urls.previewUrl).toContain("f_auto,q_auto,c_limit,w_1200");
      expect(urls.highResUrl).toContain("f_auto,q_90,c_limit,w_2400");
      expect(urls.thumbUrl).toContain("f_auto,q_auto,c_limit,w_160");
    });
  });

  describe("computeDetailZoomScale & computeCursorFollowPan", () => {
    it("chooses 2.35x detail zoom when resolution permits and caps on lower-res assets", () => {
      expect(computeDetailZoomScale(3)).toBe(2.35);
      expect(computeDetailZoomScale(1.8)).toBe(1.8);
    });

    it("maps cursor position smoothly within zoomed image bounds without blank margins", () => {
      const stageRect = { left: 0, top: 0, width: 1200, height: 800 };
      // Rendered 600x800 at 2.5x -> scaled 1500x2000 -> maxX = 150, maxY = 600
      const center = computeCursorFollowPan({
        clientX: 600,
        clientY: 400,
        scale: 2.5,
        renderedWidth: 600,
        renderedHeight: 800,
        stageRect,
      });
      expect(center.x).toBeCloseTo(0, 2);
      expect(center.y).toBeCloseTo(0, 2);

      // Top-left near edge reaches (+maxX, +maxY) smoothly without overshooting
      const topLeft = computeCursorFollowPan({
        clientX: 20,
        clientY: 20,
        scale: 2.5,
        renderedWidth: 600,
        renderedHeight: 800,
        stageRect,
      });
      expect(topLeft.x).toBeCloseTo(150, 2);
      expect(topLeft.y).toBeCloseTo(600, 2);

      // Bottom-right near edge reaches (-maxX, -maxY)
      const bottomRight = computeCursorFollowPan({
        clientX: 1180,
        clientY: 780,
        scale: 2.5,
        renderedWidth: 600,
        renderedHeight: 800,
        stageRect,
      });
      expect(bottomRight.x).toBeCloseTo(-150, 2);
      expect(bottomRight.y).toBeCloseTo(-600, 2);
    });

    it("smoothly damps values monotonically toward target and snaps cleanly when close", () => {
      const step1 = dampValue(0, 100, 10, 0.016);
      expect(step1).toBeGreaterThan(0);
      expect(step1).toBeLessThan(100);
      expect(dampValue(99.85, 100, 10, 0.016)).toBe(100);
    });
  });
});
