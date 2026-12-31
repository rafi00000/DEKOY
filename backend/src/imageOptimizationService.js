/**
 * DEKOY Centralized Image Optimization Service (Sharp Server Engine)
 *
 * Guarantees:
 * - Magic-byte content inspection (never trusts file extensions alone).
 * - Preserves aspect ratio strictly; never stretches or upscales low-res images.
 * - Preserves PNG transparency in WebP output.
 * - Detects animated WebP / APNG and preserves animation instead of silently flattening.
 * - Skips redundant re-encoding for already-optimized WebP images within preset bounds.
 * - Auto-orients EXIF rotation and strips EXIF/GPS metadata.
 * - Adaptive quality stepping from the original decoded bitmap (never iterative lossy re-encoding).
 * - Enforces configurable minimum quality threshold to preserve garment texture & stitching.
 */

const sharp = require("sharp");

const MAX_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB max raw camera input
const MAX_DECODED_PIXELS = 50_000_000; // 50 MP decompression-bomb guard

const IMAGE_PRESETS = {
  product: {
    key: "product",
    label: "Product Photography",
    maxWidth: 1600,
    maxHeight: 2000,
    initialQuality: 85,
    minQuality: 75,
    targetMinBytes: 150 * 1024,
    targetMaxBytes: 350 * 1024,
    folderSuffix: "products",
    accessMode: "public",
    cloudinaryType: "upload",
    maxUploadedBytes: 2 * 1024 * 1024,
  },
  hero_desktop: {
    key: "hero_desktop",
    label: "Desktop Hero Banner",
    maxWidth: 1920,
    maxHeight: 1080,
    initialQuality: 85,
    minQuality: 75,
    targetMinBytes: 200 * 1024,
    targetMaxBytes: 450 * 1024,
    folderSuffix: "hero",
    accessMode: "public",
    cloudinaryType: "upload",
    maxUploadedBytes: 2 * 1024 * 1024,
  },
  hero_mobile: {
    key: "hero_mobile",
    label: "Mobile Hero Banner",
    maxWidth: 1080,
    maxHeight: 1440,
    initialQuality: 82,
    minQuality: 74,
    targetMinBytes: 120 * 1024,
    targetMaxBytes: 300 * 1024,
    folderSuffix: "hero",
    accessMode: "public",
    cloudinaryType: "upload",
    maxUploadedBytes: 2 * 1024 * 1024,
  },
  category: {
    key: "category",
    label: "Category Cover",
    maxWidth: 1000,
    maxHeight: 1250,
    initialQuality: 82,
    minQuality: 74,
    targetMinBytes: 80 * 1024,
    targetMaxBytes: 200 * 1024,
    folderSuffix: "categories",
    accessMode: "public",
    cloudinaryType: "upload",
    maxUploadedBytes: 1.5 * 1024 * 1024,
  },
  collection: {
    key: "collection",
    label: "Collection Cover",
    maxWidth: 1000,
    maxHeight: 1250,
    initialQuality: 82,
    minQuality: 74,
    targetMinBytes: 80 * 1024,
    targetMaxBytes: 200 * 1024,
    folderSuffix: "collections",
    accessMode: "public",
    cloudinaryType: "upload",
    maxUploadedBytes: 1.5 * 1024 * 1024,
  },
  banner: {
    key: "banner",
    label: "Promotional / CMS Banner",
    maxWidth: 1600,
    maxHeight: 900,
    initialQuality: 82,
    minQuality: 74,
    targetMinBytes: 100 * 1024,
    targetMaxBytes: 300 * 1024,
    folderSuffix: "banners",
    accessMode: "public",
    cloudinaryType: "upload",
    maxUploadedBytes: 2 * 1024 * 1024,
  },
  return_evidence: {
    key: "return_evidence",
    label: "Return Evidence (Private)",
    maxWidth: 1200,
    maxHeight: 1200,
    initialQuality: 85,
    minQuality: 76,
    targetMinBytes: 120 * 1024,
    targetMaxBytes: 350 * 1024,
    folderSuffix: "returns",
    accessMode: "authenticated",
    cloudinaryType: "authenticated",
    maxUploadedBytes: 2 * 1024 * 1024,
  },
};

function getPresetConfig(presetKey) {
  return IMAGE_PRESETS[String(presetKey || "product")] || IMAGE_PRESETS.product;
}

/**
 * Inspects actual file magic bytes (never trusts filename extensions).
 * Detects JPEG, PNG (including APNG animation), and WebP (including animated WebP).
 */
function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { valid: false, format: null, animated: false, reason: "Empty or truncated file." };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, format: "jpeg", mimeType: "image/jpeg", animated: false };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    // Check for APNG 'acTL' chunk within first 4 KB
    const headerSlice = buffer.subarray(0, Math.min(buffer.length, 4096));
    const animated = headerSlice.includes(Buffer.from("acTL", "ascii"));
    return { valid: true, format: "png", mimeType: "image/png", animated };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    const headerSlice = buffer.subarray(0, Math.min(buffer.length, 4096));
    const animated = headerSlice.includes(Buffer.from("ANIM", "ascii"));
    return { valid: true, format: "webp", mimeType: "image/webp", animated };
  }

  return {
    valid: false,
    format: null,
    animated: false,
    reason: "Unsupported or invalid image file. Only JPG, JPEG, PNG, and WebP are permitted.",
  };
}

/**
 * Computes aspect-ratio-preserving dimensions inside a bounding box without upscaling.
 */
function computeBoundingBoxDimensions(srcWidth, srcHeight, maxWidth, maxHeight) {
  const w = Math.max(1, Math.round(srcWidth || 1));
  const h = Math.max(1, Math.round(srcHeight || 1));
  const scale = Math.min(1, maxWidth / w, maxHeight / h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    resized: scale < 1,
  };
}

function computeSavingsPercent(originalBytes, optimizedBytes) {
  if (!originalBytes || originalBytes <= 0) return 0;
  const diff = originalBytes - optimizedBytes;
  return Math.max(0, Math.round((diff / originalBytes) * 100));
}

/**
 * Optimizes an image buffer using Sharp according to the chosen DEKOY preset.
 */
async function optimizeImageBuffer(inputBuffer, presetKey = "product") {
  const preset = getPresetConfig(presetKey);
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw Object.assign(new Error("Image file is empty."), { status: 400 });
  }
  if (inputBuffer.length > MAX_INPUT_BYTES) {
    throw Object.assign(
      new Error(`Input image exceeds the ${Math.round(MAX_INPUT_BYTES / (1024 * 1024))} MB limit.`),
      { status: 400 }
    );
  }

  const detected = detectImageFormat(inputBuffer);
  if (!detected.valid) {
    throw Object.assign(new Error(detected.reason), { status: 400 });
  }

  const originalBytes = inputBuffer.length;

  let meta;
  try {
    meta = await sharp(inputBuffer, {
      limitInputPixels: MAX_DECODED_PIXELS,
      animated: detected.animated,
    }).metadata();
  } catch {
    throw Object.assign(new Error("Image file appears corrupted or unreadable."), { status: 400 });
  }

  const rawW = meta.width || 0;
  const rawH = meta.height || 0;
  if (rawW <= 0 || rawH <= 0) {
    throw Object.assign(new Error("Could not read valid image dimensions."), { status: 400 });
  }
  if (rawW * rawH > MAX_DECODED_PIXELS) {
    throw Object.assign(new Error("Image resolution exceeds the 50-megapixel safety limit."), {
      status: 400,
    });
  }

  // Account for EXIF orientation 5-8 swapping width/height
  const swapped = meta.orientation && meta.orientation >= 5 && meta.orientation <= 8;
  const orientedW = swapped ? rawH : rawW;
  const orientedH = swapped ? rawW : rawH;

  // Handle animated WebP / APNG separately so animation is NEVER silently stripped
  if (detected.animated) {
    const outDims = computeBoundingBoxDimensions(
      orientedW,
      orientedH,
      preset.maxWidth,
      preset.maxHeight
    );
    const animOut = await sharp(inputBuffer, {
      animated: true,
      limitInputPixels: MAX_DECODED_PIXELS,
    })
      .resize({
        width: outDims.width,
        height: outDims.height,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: preset.initialQuality, effort: 4 })
      .toBuffer();

    const finalBuf = animOut.length < originalBytes ? animOut : inputBuffer;
    const finalFmt = animOut.length < originalBytes ? "webp" : detected.format;
    return {
      buffer: finalBuf,
      format: finalFmt,
      mimeType: `image/${finalFmt}`,
      width: outDims.width,
      height: outDims.height,
      hasAlpha: Boolean(meta.hasAlpha),
      originalBytes,
      optimizedBytes: finalBuf.length,
      savingsPercent: computeSavingsPercent(originalBytes, finalBuf.length),
      qualityUsed: preset.initialQuality,
      passthrough: finalBuf === inputBuffer,
      animated: true,
      preset: preset.key,
    };
  }

  const targetDims = computeBoundingBoxDimensions(
    orientedW,
    orientedH,
    preset.maxWidth,
    preset.maxHeight
  );

  // Skip unnecessary recompression when already an optimized WebP within bounds & target size
  if (
    detected.format === "webp" &&
    !targetDims.resized &&
    !swapped &&
    originalBytes <= preset.targetMaxBytes
  ) {
    return {
      buffer: inputBuffer,
      format: "webp",
      mimeType: "image/webp",
      width: orientedW,
      height: orientedH,
      hasAlpha: Boolean(meta.hasAlpha),
      originalBytes,
      optimizedBytes: originalBytes,
      savingsPercent: 0,
      qualityUsed: null,
      passthrough: true,
      animated: false,
      preset: preset.key,
    };
  }

  // Adaptive compression — always encodes from the original input buffer (no lossy chaining!)
  const encodeFromSource = async (width, height, quality) => {
    const pipeline = sharp(inputBuffer, { limitInputPixels: MAX_DECODED_PIXELS })
      .rotate() // Apply EXIF orientation & strip EXIF/GPS metadata cleanly
      .resize({
        width,
        height,
        fit: "inside",
        withoutEnlargement: true,
      });

    const out = await pipeline
      .webp({
        quality,
        alphaQuality: meta.hasAlpha ? Math.min(100, quality + 8) : undefined,
        effort: 5,
        smartSubsample: true,
      })
      .toBuffer({ resolveWithObject: true });

    return out;
  };

  // Build quality ladder from initialQuality down to minQuality
  const qualities = [];
  for (let q = preset.initialQuality; q >= preset.minQuality; q -= 3) {
    qualities.push(q);
  }
  if (qualities[qualities.length - 1] !== preset.minQuality) {
    qualities.push(preset.minQuality);
  }

  let best = null;
  let usedQuality = preset.initialQuality;

  for (const q of qualities) {
    const candidate = await encodeFromSource(targetDims.width, targetDims.height, q);
    best = candidate;
    usedQuality = q;
    if (candidate.data.length <= preset.targetMaxBytes) {
      break;
    }
  }

  // Optional single gentle resolution step (0.85x, never below 800px longest side) if still oversized
  if (
    best &&
    best.data.length > preset.targetMaxBytes &&
    Math.max(targetDims.width, targetDims.height) > 960
  ) {
    const scaledW = Math.max(800, Math.round(targetDims.width * 0.85));
    const scaledH = Math.max(800, Math.round(targetDims.height * 0.85));
    const resizedCandidate = await encodeFromSource(scaledW, scaledH, preset.minQuality);
    if (resizedCandidate.data.length < best.data.length) {
      best = resizedCandidate;
      usedQuality = preset.minQuality;
    }
  }

  // Never output a larger file than an already-fitting WebP original
  if (
    detected.format === "webp" &&
    !targetDims.resized &&
    best.data.length >= originalBytes
  ) {
    return {
      buffer: inputBuffer,
      format: "webp",
      mimeType: "image/webp",
      width: orientedW,
      height: orientedH,
      hasAlpha: Boolean(meta.hasAlpha),
      originalBytes,
      optimizedBytes: originalBytes,
      savingsPercent: 0,
      qualityUsed: null,
      passthrough: true,
      animated: false,
      preset: preset.key,
    };
  }

  return {
    buffer: best.data,
    format: "webp",
    mimeType: "image/webp",
    width: best.info.width,
    height: best.info.height,
    hasAlpha: Boolean(meta.hasAlpha),
    originalBytes,
    optimizedBytes: best.data.length,
    savingsPercent: computeSavingsPercent(originalBytes, best.data.length),
    qualityUsed: usedQuality,
    passthrough: false,
    animated: false,
    preset: preset.key,
  };
}

module.exports = {
  IMAGE_PRESETS,
  MAX_INPUT_BYTES,
  MAX_DECODED_PIXELS,
  getPresetConfig,
  detectImageFormat,
  computeBoundingBoxDimensions,
  computeSavingsPercent,
  optimizeImageBuffer,
};
