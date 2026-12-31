"use client";

import {
  CLIENT_IMAGE_PRESETS,
  MAX_IMAGE_DECODED_PIXELS,
  MAX_IMAGE_INPUT_BYTES,
  computeFitDimensions,
  computeSavingsPct,
  inspectImageMagicBytes,
  type ImageOptimizationPresetKey,
  type ImagePresetSpec,
} from "@/lib/imageOptimizationConfig";

export type UploadProcessingStage =
  | "validating"
  | "optimizing"
  | "converting"
  | "uploading"
  | "completed"
  | "failed";

export interface OptimizedImageResult {
  file: File;
  previewUrl: string;
  originalBytes: number;
  optimizedBytes: number;
  savingsPercent: number;
  width: number;
  height: number;
  format: string;
  qualityUsed: number | null;
  passthrough: boolean;
  animated: boolean;
}

export interface UploadedImageMetadata {
  publicId: string;
  secureUrl: string;
  folder: string;
  preset: ImageOptimizationPresetKey;
  accessMode: "public" | "authenticated";
  width: number;
  height: number;
  format: string;
  bytes: number;
  originalBytes: number;
  savingsPercent: number;
  verified: boolean;
}

/**
 * Inline Web Worker source for non-blocking OffscreenCanvas resize + adaptive WebP encoding.
 * Encodes every quality step directly from the original decoded ImageBitmap (no lossy chaining).
 */
const WORKER_SOURCE = `
self.onmessage = async (event) => {
  const { file, preset, format } = event.data;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const srcW = bitmap.width;
    const srcH = bitmap.height;
    if (srcW <= 0 || srcH <= 0 || srcW * srcH > ${MAX_IMAGE_DECODED_PIXELS}) {
      bitmap.close();
      self.postMessage({ error: "Image resolution exceeds the 50-megapixel safety limit." });
      return;
    }

    const scale = Math.min(1, preset.maxWidth / srcW, preset.maxHeight / srcH);
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));
    const resized = scale < 1;

    // Skip re-encoding already-optimized WebP within bounds and target size
    if (format === "webp" && !resized && file.size <= preset.targetMaxBytes) {
      bitmap.close();
      self.postMessage({
        passthrough: true,
        blob: file,
        width: srcW,
        height: srcH,
        format: "webp",
        qualityUsed: null
      });
      return;
    }

    const encodeAt = async (w, h, q) => {
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      return await canvas.convertToBlob({ type: "image/webp", quality: q / 100 });
    };

    const qualities = [];
    for (let q = preset.initialQuality; q >= preset.minQuality; q -= 3) {
      qualities.push(q);
    }
    if (qualities[qualities.length - 1] !== preset.minQuality) {
      qualities.push(preset.minQuality);
    }

    let bestBlob = null;
    let bestW = targetW;
    let bestH = targetH;
    let usedQ = preset.initialQuality;

    for (const q of qualities) {
      const candidate = await encodeAt(targetW, targetH, q);
      bestBlob = candidate;
      usedQ = q;
      if (candidate.size <= preset.targetMaxBytes) break;
    }

    // Gentle single resolution step if still over target size and large enough
    if (bestBlob && bestBlob.size > preset.targetMaxBytes && Math.max(targetW, targetH) > 960) {
      const s2 = 0.85;
      const w2 = Math.max(800, Math.round(targetW * s2));
      const h2 = Math.max(800, Math.round(targetH * s2));
      const candidate = await encodeAt(w2, h2, preset.minQuality);
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
        bestW = w2;
        bestH = h2;
        usedQ = preset.minQuality;
      }
    }

    bitmap.close();

    // Never return a larger file than an already-fitting WebP original
    if (format === "webp" && !resized && bestBlob && bestBlob.size >= file.size) {
      self.postMessage({
        passthrough: true,
        blob: file,
        width: srcW,
        height: srcH,
        format: "webp",
        qualityUsed: null
      });
      return;
    }

    self.postMessage({
      passthrough: false,
      blob: bestBlob,
      width: bestW,
      height: bestH,
      format: bestBlob.type === "image/webp" ? "webp" : format,
      qualityUsed: usedQ
    });
  } catch (err) {
    self.postMessage({ error: err?.message || "Failed to decode or optimize image." });
  }
};
`;

function canUseOffscreenWorker(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof createImageBitmap !== "undefined"
  );
}

async function optimizeViaWorker(
  file: File,
  preset: ImagePresetSpec,
  format: "jpeg" | "png" | "webp"
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  format: string;
  qualityUsed: number | null;
  passthrough: boolean;
}> {
  const workerBlob = new Blob([WORKER_SOURCE], { type: "application/javascript" });
  const workerUrl = URL.createObjectURL(workerBlob);
  const worker = new Worker(workerUrl);

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
    };
    worker.onmessage = (e) => {
      cleanup();
      if (e.data?.error) {
        reject(new Error(e.data.error));
      } else {
        resolve(e.data);
      }
    };
    worker.onerror = (err) => {
      cleanup();
      reject(new Error(err.message || "Worker image optimization failed"));
    };
    worker.postMessage({ file, preset, format });
  });
}

async function optimizeViaMainThreadCanvas(
  file: File,
  preset: ImagePresetSpec,
  format: "jpeg" | "png" | "webp"
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  format: string;
  qualityUsed: number | null;
  passthrough: boolean;
}> {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image file is corrupted or unreadable."));
      el.src = objUrl;
    });

    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (srcW <= 0 || srcH <= 0 || srcW * srcH > MAX_IMAGE_DECODED_PIXELS) {
      throw new Error("Image resolution exceeds the 50-megapixel safety limit.");
    }

    const fit = computeFitDimensions(srcW, srcH, preset.maxWidth, preset.maxHeight);
    if (format === "webp" && !fit.resized && file.size <= preset.targetMaxBytes) {
      return {
        blob: file,
        width: srcW,
        height: srcH,
        format: "webp",
        qualityUsed: null,
        passthrough: true,
      };
    }

    const encodeAt = async (w: number, h: number, q: number): Promise<Blob> => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return new Promise((res, rej) => {
        canvas.toBlob(
          (b) => (b ? res(b) : rej(new Error("WebP conversion failed"))),
          "image/webp",
          q / 100
        );
      });
    };

    const qualities: number[] = [];
    for (let q = preset.initialQuality; q >= preset.minQuality; q -= 3) {
      qualities.push(q);
    }
    if (qualities[qualities.length - 1] !== preset.minQuality) {
      qualities.push(preset.minQuality);
    }

    let bestBlob: Blob | null = null;
    let bestW = fit.width;
    let bestH = fit.height;
    let usedQ = preset.initialQuality;

    for (const q of qualities) {
      const candidate = await encodeAt(fit.width, fit.height, q);
      bestBlob = candidate;
      usedQ = q;
      if (candidate.size <= preset.targetMaxBytes) break;
    }

    if (bestBlob && bestBlob.size > preset.targetMaxBytes && Math.max(fit.width, fit.height) > 960) {
      const w2 = Math.max(800, Math.round(fit.width * 0.85));
      const h2 = Math.max(800, Math.round(fit.height * 0.85));
      const candidate = await encodeAt(w2, h2, preset.minQuality);
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
        bestW = w2;
        bestH = h2;
        usedQ = preset.minQuality;
      }
    }

    if (!bestBlob || (format === "webp" && !fit.resized && bestBlob.size >= file.size)) {
      return {
        blob: file,
        width: srcW,
        height: srcH,
        format: "webp",
        qualityUsed: null,
        passthrough: true,
      };
    }

    return {
      blob: bestBlob,
      width: bestW,
      height: bestH,
      format: bestBlob.type === "image/webp" ? "webp" : format,
      qualityUsed: usedQ,
      passthrough: false,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * Full client-side pipeline: Validate -> Resize -> Adaptive Compress -> Convert to WebP -> Preview.
 */
export async function optimizeImageInBrowser(
  file: File,
  presetKey: ImageOptimizationPresetKey = "product",
  onStage?: (stage: UploadProcessingStage) => void
): Promise<OptimizedImageResult> {
  const preset = CLIENT_IMAGE_PRESETS[presetKey] || CLIENT_IMAGE_PRESETS.product;

  onStage?.("validating");
  if (file.size <= 0) {
    throw new Error("Selected file is empty.");
  }
  if (file.size > MAX_IMAGE_INPUT_BYTES) {
    throw new Error("Image file must be under 15 MB before optimization.");
  }

  const magic = await inspectImageMagicBytes(file);
  if (!magic.valid || !magic.format) {
    throw new Error(magic.reason || "Unsupported or corrupted image file.");
  }

  // Animated WebP / APNG: preserve animation cleanly rather than flattening frames on canvas
  if (magic.animated) {
    const previewUrl = URL.createObjectURL(file);
    return {
      file,
      previewUrl,
      originalBytes: file.size,
      optimizedBytes: file.size,
      savingsPercent: 0,
      width: 0,
      height: 0,
      format: magic.format,
      qualityUsed: null,
      passthrough: true,
      animated: true,
    };
  }

  onStage?.("optimizing");
  let encoded;
  try {
    encoded = canUseOffscreenWorker()
      ? await optimizeViaWorker(file, preset, magic.format)
      : await optimizeViaMainThreadCanvas(file, preset, magic.format);
  } catch {
    // Fallback cleanly to main-thread canvas if worker OffscreenCanvas WebP isn't supported
    encoded = await optimizeViaMainThreadCanvas(file, preset, magic.format);
  }

  onStage?.("converting");
  const baseName = file.name.replace(/\.[^.]+$/, "") || "dekoy-image";
  const ext = encoded.format === "webp" ? "webp" : encoded.format;
  const mime = encoded.format === "webp" ? "image/webp" : file.type || "image/webp";
  const optimizedFile = new File([encoded.blob], `${baseName}.${ext}`, {
    type: mime,
    lastModified: Date.now(),
  });

  const previewUrl = URL.createObjectURL(optimizedFile);

  return {
    file: optimizedFile,
    previewUrl,
    originalBytes: file.size,
    optimizedBytes: optimizedFile.size,
    savingsPercent: computeSavingsPct(file.size, optimizedFile.size),
    width: encoded.width,
    height: encoded.height,
    format: encoded.format,
    qualityUsed: encoded.qualityUsed,
    passthrough: encoded.passthrough,
    animated: false,
  };
}

function uploadViaXhr(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);

    const onAbort = () => xhr.abort();
    if (signal) {
      if (signal.aborted) {
        reject(new Error("Upload cancelled."));
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(98, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(xhr.responseText || "{}");
      } catch {
        json = {};
      }
      resolve({ status: xhr.status, json });
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("Network error during upload. Please retry."));
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("Upload was cancelled."));
    };

    xhr.send(formData);
  });
}

/**
 * Uploads ONLY the optimized image to Cloudinary:
 *  1. Preferred: Server-signed direct upload from browser to Cloudinary + server verification (/confirm).
 *  2. Fallback: Server-side Sharp fallback route (/api/admin/media/upload).
 */
export async function uploadOptimizedImageToCloudinary(
  optimized: OptimizedImageResult,
  presetKey: ImageOptimizationPresetKey = "product",
  options: {
    alt?: string;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<UploadedImageMetadata> {
  // Attempt 1: Authenticated signed direct upload to Cloudinary
  const signRes = await fetch("/api/admin/media/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      preset: presetKey,
      optimizedBytes: optimized.optimizedBytes,
      format: optimized.format === "jpeg" ? "jpg" : optimized.format,
    }),
    signal: options.signal,
  });

  if (signRes.ok) {
    const signData = (await signRes.json()) as {
      cloudName: string;
      apiKey: string;
      signature: string;
      timestamp: number;
      folder: string;
      type: string;
      allowedFormats: string;
    };

    const cloudForm = new FormData();
    cloudForm.append("file", optimized.file);
    cloudForm.append("api_key", signData.apiKey);
    cloudForm.append("timestamp", String(signData.timestamp));
    cloudForm.append("signature", signData.signature);
    cloudForm.append("folder", signData.folder);
    cloudForm.append("type", signData.type);
    cloudForm.append("allowed_formats", signData.allowedFormats);

    const directUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(signData.cloudName)}/image/upload`;
    const directRes = await uploadViaXhr(
      directUrl,
      cloudForm,
      options.onProgress,
      options.signal
    );

    if (directRes.status >= 200 && directRes.status < 300 && directRes.json.public_id) {
      // Server-side verification & metadata persistence
      const confirmRes = await fetch("/api/admin/media/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicId: String(directRes.json.public_id),
          preset: presetKey,
          originalBytes: optimized.originalBytes,
          alt: options.alt || "",
        }),
        signal: options.signal,
      });
      const confirmed = await confirmRes.json().catch(() => ({}));
      if (!confirmRes.ok) {
        throw new Error(String(confirmed.message || "Could not verify Cloudinary upload."));
      }
      options.onProgress?.(100);
      return confirmed as UploadedImageMetadata;
    }

    const cloudErr =
      (directRes.json.error as { message?: string } | undefined)?.message ||
      "Cloudinary rejected the upload.";
    throw new Error(cloudErr);
  }

  // If Cloudinary is simply not configured (503) or unauthorized (401/403), surface real error cleanly
  if (signRes.status === 401 || signRes.status === 403 || signRes.status === 503) {
    const errBody = await signRes.json().catch(() => ({}));
    throw new Error(String(errBody.message || "Upload failed. Check Cloudinary configuration."));
  }

  // Fallback: Server-side Sharp optimization & upload route
  const fallbackForm = new FormData();
  fallbackForm.append("file", optimized.file);
  fallbackForm.append("preset", presetKey);
  fallbackForm.append("originalBytes", String(optimized.originalBytes));
  if (options.alt) fallbackForm.append("alt", options.alt);

  const fallbackRes = await uploadViaXhr(
    "/api/admin/media/upload",
    fallbackForm,
    options.onProgress,
    options.signal
  );

  if (fallbackRes.status < 200 || fallbackRes.status >= 300) {
    throw new Error(String(fallbackRes.json.message || "Upload failed."));
  }
  options.onProgress?.(100);
  return fallbackRes.json as unknown as UploadedImageMetadata;
}

/**
 * Limits concurrent async work (prevents browser memory spikes during batch image processing).
 */
export async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  const safeLimit = Math.max(1, Math.min(limit, items.length || 1));
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: safeLimit }, () => next()));
}
