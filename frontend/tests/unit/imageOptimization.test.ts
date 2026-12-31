import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import {
  CLIENT_IMAGE_PRESETS,
  computeFitDimensions,
  computeSavingsPct,
  formatBytes,
} from "@/lib/imageOptimizationConfig";

const require = createRequire(import.meta.url);
const sharp = require(path.resolve(__dirname, "../../../backend/node_modules/sharp"));
const {
  IMAGE_PRESETS,
  computeBoundingBoxDimensions,
  detectImageFormat,
  optimizeImageBuffer,
} = require(path.resolve(__dirname, "../../../backend/src/imageOptimizationService.js"));

async function makeSyntheticPhotoBuffer(
  width: number,
  height: number,
  format: "jpeg" | "png" | "webp",
  options: { alpha?: boolean; quality?: number } = {}
): Promise<Buffer> {
  const channels = options.alpha ? 4 : 3;
  const raw = Buffer.alloc(width * height * channels);
  // Deterministic fine woven textile-like pattern + subtle tonal gradient
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels;
      const weave = ((x ^ y) & 7) * 4;
      raw[idx] = Math.min(255, Math.round((x / width) * 90 + weave)); // R
      raw[idx + 1] = Math.min(255, Math.round(95 + (y / height) * 55 + weave)); // G (Bottle Green range)
      raw[idx + 2] = Math.min(255, Math.round(70 + weave)); // B
      if (channels === 4) {
        raw[idx + 3] = x < width / 4 ? 0 : 255; // Transparent border region
      }
    }
  }
  const img = sharp(raw, { raw: { width, height, channels } });
  if (format === "jpeg") return img.jpeg({ quality: options.quality ?? 95 }).toBuffer();
  if (format === "png") return img.png({ compressionLevel: 2 }).toBuffer();
  return img.webp({ quality: options.quality ?? 80 }).toBuffer();
}

describe("DEKOY Centralized Image Optimization & WebP Pipeline", () => {
  it("resizes and adaptively compresses large portrait product JPEG to WebP preserving 3:4 ratio and min quality >= 75", async () => {
    const rawJpeg = await makeSyntheticPhotoBuffer(2400, 3200, "jpeg", { quality: 96 });
    const result = await optimizeImageBuffer(rawJpeg, "product");

    expect(result.format).toBe("webp");
    expect(result.passthrough).toBe(false);
    expect(result.width).toBe(1500);
    expect(result.height).toBe(2000);
    expect(result.qualityUsed).toBeGreaterThanOrEqual(IMAGE_PRESETS.product.minQuality);
    expect(result.optimizedBytes).toBeLessThan(result.originalBytes);
    expect(result.savingsPercent).toBeGreaterThan(20);

    const verifiedMeta = await sharp(result.buffer).metadata();
    expect(verifiedMeta.format).toBe("webp");
    expect(verifiedMeta.width).toBe(1500);
    expect(verifiedMeta.height).toBe(2000);
  }, 15000);

  it("resizes large landscape desktop hero JPEG cleanly to 1920x1080 WebP", async () => {
    const heroJpeg = await makeSyntheticPhotoBuffer(2880, 1620, "jpeg", { quality: 95 });
    const result = await optimizeImageBuffer(heroJpeg, "hero_desktop");

    expect(result.format).toBe("webp");
    expect(result.width).toBe(1920);
    expect(result.height).toBe(1080);
    expect(result.optimizedBytes).toBeLessThan(result.originalBytes);
  }, 15000);

  it("preserves PNG alpha transparency when converting transparent PNG to WebP", async () => {
    const pngAlpha = await makeSyntheticPhotoBuffer(1200, 1200, "png", { alpha: true });
    const result = await optimizeImageBuffer(pngAlpha, "category");

    expect(result.format).toBe("webp");
    expect(result.hasAlpha).toBe(true);
    expect(result.width).toBe(1000);
    expect(result.height).toBe(1000);

    const decodedMeta = await sharp(result.buffer).metadata();
    expect(decodedMeta.format).toBe("webp");
    expect(decodedMeta.hasAlpha).toBe(true);
  });

  it("skips unnecessary recompression for already-optimized WebP within preset bounds", async () => {
    const smallWebp = await makeSyntheticPhotoBuffer(800, 1000, "webp", { quality: 80 });
    expect(smallWebp.length).toBeLessThan(IMAGE_PRESETS.product.targetMaxBytes);

    const result = await optimizeImageBuffer(smallWebp, "product");
    expect(result.passthrough).toBe(true);
    expect(result.buffer.equals(smallWebp)).toBe(true);
    expect(result.width).toBe(800);
    expect(result.height).toBe(1000);
  });

  it("never upscales low-resolution original images", async () => {
    const smallJpeg = await makeSyntheticPhotoBuffer(420, 560, "jpeg", { quality: 92 });
    const result = await optimizeImageBuffer(smallJpeg, "product");

    expect(result.width).toBe(420);
    expect(result.height).toBe(560);
    expect(result.format).toBe("webp");
  });

  it("rejects corrupted, spoofed-extension, and unsupported files via magic-byte inspection", async () => {
    const fakeJpg = Buffer.from("<html><body>not an image</body></html>", "utf8");
    expect(detectImageFormat(fakeJpg).valid).toBe(false);
    await expect(optimizeImageBuffer(fakeJpg, "product")).rejects.toMatchObject({ status: 400 });

    const truncatedJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    await expect(optimizeImageBuffer(truncatedJpg, "product")).rejects.toMatchObject({ status: 400 });
  });

  it("keeps return_evidence private with authenticated delivery and matches client/server presets", () => {
    expect(IMAGE_PRESETS.return_evidence.accessMode).toBe("authenticated");
    expect(IMAGE_PRESETS.return_evidence.cloudinaryType).toBe("authenticated");
    expect(IMAGE_PRESETS.return_evidence.folderSuffix).toBe("returns");
    expect(CLIENT_IMAGE_PRESETS.return_evidence.isPrivate).toBe(true);

    expect(computeBoundingBoxDimensions(4000, 3000, 1200, 1200)).toEqual({
      width: 1200,
      height: 900,
      resized: true,
    });
    expect(computeFitDimensions(600, 800, 1600, 2000)).toEqual({
      width: 600,
      height: 800,
      resized: false,
    });
    expect(computeSavingsPct(1000, 250)).toBe(75);
    expect(formatBytes(256 * 1024)).toBe("256 KB");
  });
});
