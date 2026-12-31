export interface ImageLoaderParams {
  src: string;
  width: number;
  quality?: number;
}

const LOCAL_STUDIO_WEBP_RE = /^(\/images\/[^/?#]+?)(?<!-sm)(?<!-md)\.webp$/i;

/**
 * Custom Next.js image loader supporting:
 * 1. Local studio WebP assets (/images/*.webp) with responsive -sm (480w) and -md (828w) variants
 * 2. Local static brand assets (/brand/...)
 * 3. Cloudinary public_ids (e.g. "dekoy/hero/autumn-01") with f_auto,q_auto,c_limit,w_...
 * 4. Absolute HTTPS URLs (full Cloudinary or Unsplash URLs)
 */
export function buildImageUrl(
  src: string,
  width?: number,
  quality: number | "auto" = "auto"
): string {
  if (!src) return "/brand/dekoy-mark.png";
  if (src.startsWith("/")) {
    if (width) {
      const match = LOCAL_STUDIO_WEBP_RE.exec(src);
      if (match) {
        if (width <= 480) return `${match[1]}-sm.webp`;
        if (width <= 828) return `${match[1]}-md.webp`;
      }
    }
    return src;
  }

  if (src.startsWith("http://") || src.startsWith("https://")) {
    if (src.includes("res.cloudinary.com") && src.includes("/image/upload/")) {
      const transforms = [
        "f_auto",
        `q_${quality}`,
        "c_limit",
        width ? `w_${width}` : null,
      ]
        .filter(Boolean)
        .join(",");
      return src.replace("/image/upload/", `/image/upload/${transforms}/`);
    }
    if (src.includes("images.unsplash.com") && width) {
      const url = new URL(src);
      url.searchParams.set("w", String(width));
      url.searchParams.set("auto", "format");
      url.searchParams.set("q", String(quality === "auto" ? 80 : quality));
      return url.toString();
    }
    return src;
  }

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (!cloudName) return src;

  const transforms = [
    "f_auto",
    `q_${quality}`,
    "c_limit",
    width ? `w_${width}` : null,
  ]
    .filter(Boolean)
    .join(",");

  return `https://res.cloudinary.com/${cloudName}/image/upload/${transforms}/${src.replace(/^\/+/, "")}`;
}

export default function dekoyImageLoader({ src, width, quality }: ImageLoaderParams): string {
  return buildImageUrl(src, width, quality ?? "auto");
}
