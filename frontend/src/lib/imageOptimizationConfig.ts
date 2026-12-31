export type ImageOptimizationPresetKey =
  | "product"
  | "hero_desktop"
  | "hero_mobile"
  | "category"
  | "collection"
  | "banner"
  | "return_evidence";

export interface ImagePresetSpec {
  key: ImageOptimizationPresetKey;
  label: string;
  maxWidth: number;
  maxHeight: number;
  initialQuality: number; // 0-100
  minQuality: number; // 0-100
  targetMinBytes: number;
  targetMaxBytes: number;
  folderSuffix: string;
  isPrivate: boolean;
}

export const MAX_IMAGE_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMAGE_DECODED_PIXELS = 50_000_000; // 50 MP

export const CLIENT_IMAGE_PRESETS: Record<ImageOptimizationPresetKey, ImagePresetSpec> = {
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
    isPrivate: false,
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
    isPrivate: false,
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
    isPrivate: false,
  },
  category: {
    key: "category",
    label: "Category Image",
    maxWidth: 1000,
    maxHeight: 1250,
    initialQuality: 82,
    minQuality: 74,
    targetMinBytes: 80 * 1024,
    targetMaxBytes: 200 * 1024,
    folderSuffix: "categories",
    isPrivate: false,
  },
  collection: {
    key: "collection",
    label: "Collection Image",
    maxWidth: 1000,
    maxHeight: 1250,
    initialQuality: 82,
    minQuality: 74,
    targetMinBytes: 80 * 1024,
    targetMaxBytes: 200 * 1024,
    folderSuffix: "collections",
    isPrivate: false,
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
    isPrivate: false,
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
    isPrivate: true,
  },
};

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function computeSavingsPct(originalBytes: number, optimizedBytes: number): number {
  if (!originalBytes || originalBytes <= 0) return 0;
  return Math.max(0, Math.round(((originalBytes - optimizedBytes) / originalBytes) * 100));
}

export function computeFitDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number; resized: boolean } {
  const w = Math.max(1, Math.round(srcWidth));
  const h = Math.max(1, Math.round(srcHeight));
  const scale = Math.min(1, maxWidth / w, maxHeight / h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    resized: scale < 1,
  };
}

function bytesContainAscii(bytes: Uint8Array, needle: string): boolean {
  const target = Array.from(needle).map((ch) => ch.charCodeAt(0));
  outer: for (let i = 0; i <= bytes.length - target.length; i++) {
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) continue outer;
    }
    return true;
  }
  return false;
}

export async function inspectImageMagicBytes(file: Blob): Promise<{
  valid: boolean;
  format: "jpeg" | "png" | "webp" | null;
  animated: boolean;
  reason?: string;
}> {
  if (file.size < 12) {
    return { valid: false, format: null, animated: false, reason: "File is empty or corrupted." };
  }
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());

  // JPEG: FF D8 FF
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return { valid: true, format: "jpeg", animated: false };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    const animated = bytesContainAscii(head, "acTL");
    return { valid: true, format: "png", animated };
  }

  // WebP: RIFF....WEBP
  if (
    head[0] === 0x52 &&
    head[1] === 0x49 &&
    head[2] === 0x46 &&
    head[3] === 0x46 &&
    head[8] === 0x57 &&
    head[9] === 0x45 &&
    head[10] === 0x42 &&
    head[11] === 0x50
  ) {
    const animated = bytesContainAscii(head, "ANIM");
    return { valid: true, format: "webp", animated };
  }

  return {
    valid: false,
    format: null,
    animated: false,
    reason: "Unsupported or corrupted image. Please upload a valid JPG, JPEG, PNG, or WebP file.",
  };
}
