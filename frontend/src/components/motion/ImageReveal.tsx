"use client";

import Image, { type ImageProps } from "next/image";
import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";

export interface ImageRevealProps extends ImageProps {
  /** Optional class for the subtle placeholder shimmer shown while loading */
  placeholderClassName?: string;
  /** Disable fade-in for priority/LCP images that should appear immediately */
  immediate?: boolean;
}

/**
 * Progressive product & editorial image reveal:
 * - Preserves aspect ratio & zero layout shift
 * - Smooth 240ms opacity transition once loaded
 * - Never delays priority/LCP or already-cached images
 */
export function ImageReveal({
  className,
  placeholderClassName,
  immediate,
  priority,
  onLoad,
  alt,
  ...props
}: ImageRevealProps) {
  const skipFade = Boolean(immediate || priority);
  const [loaded, setLoaded] = useState(skipFade);

  const handleLoad = useCallback<NonNullable<ImageProps["onLoad"]>>(
    (event) => {
      setLoaded(true);
      onLoad?.(event);
    },
    [onLoad]
  );

  // Sync immediately if browser served image from memory cache before React mounted
  const imgRef = useCallback(
    (node: HTMLImageElement | null) => {
      if (node && node.complete && node.naturalWidth > 0) {
        setLoaded(true);
      }
    },
    []
  );

  return (
    <>
      {!loaded && (
        <span
          aria-hidden="true"
          className={cn(
            "dekoy-skeleton pointer-events-none absolute inset-0",
            placeholderClassName
          )}
        />
      )}
      <Image
        {...props}
        ref={imgRef}
        alt={alt}
        priority={priority}
        onLoad={handleLoad}
        className={cn(
          className,
          !skipFade &&
            "transition-opacity duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
          loaded ? "opacity-100" : "opacity-0"
        )}
      />
    </>
  );
}
