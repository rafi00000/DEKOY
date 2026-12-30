"use client";

import dynamic from "next/dynamic";
import { getImageProps } from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { HeroFallback } from "@/components/hero/HeroFallback";
import { cn } from "@/lib/utils";
import type { HeroSettingsDTO, HeroSlideDTO } from "@/types/storefront";

const HeroCopy = dynamic(
  () => import("@/components/hero/HeroCopy").then((m) => m.HeroCopy),
  { ssr: true }
);

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function HeroCarousel({
  slides,
  settings,
  previewViewport,
}: {
  slides: HeroSlideDTO[];
  settings: HeroSettingsDTO;
  /** Used in Admin CMS preview to force mobile or desktop frame aspect */
  previewViewport?: "desktop" | "mobile";
}) {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false
  );

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = slides.length;
  const activeIndex = count > 0 ? index % count : 0;
  const multi = count > 1;

  const step = useCallback(
    (delta: 1 | -1) => {
      if (count <= 1) return;
      setIndex((i) => (i + delta + count) % count);
    },
    [count]
  );

  useEffect(() => {
    if (!multi || !settings.autoplayEnabled || paused || reducedMotion) return;
    const interval = Math.min(12000, Math.max(4000, settings.autoplayIntervalMs || 6500));
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        setIndex((i) => (i + 1) % count);
      }
    }, interval);
    return () => clearInterval(timer);
  }, [multi, settings.autoplayEnabled, settings.autoplayIntervalMs, paused, reducedMotion, count]);

  if (!settings.isEnabled || count === 0) {
    return <HeroFallback settings={settings} />;
  }

  const active = slides[activeIndex];
  const containerAspect =
    previewViewport === "mobile"
      ? "aspect-[4/5] w-full"
      : previewViewport === "desktop"
        ? "aspect-[16/9] w-full"
        : "aspect-[4/5] max-h-[70svh] min-h-[26rem] w-full md:aspect-auto md:h-[calc(100svh-4.5rem)] md:max-h-[58rem] md:min-h-[34rem]";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured campaign"
      tabIndex={multi ? 0 : undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (!multi) return;
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (!multi || touchStartX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
        touchStartX.current = null;
      }}
      className={cn(
        "group relative overflow-hidden bg-forest text-ivory outline-none",
        containerAspect
      )}
    >
      {slides.map((slide, i) => {
        const shown = i === activeIndex;
        const opacity = Math.min(85, Math.max(0, slide.overlayOpacity ?? 45)) / 100;
        return (
          <div
            key={slide.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`Slide ${i + 1} of ${count}`}
            aria-hidden={!shown}
            className={cn(
              "absolute inset-0 transition-opacity duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
              shown ? "z-[1] opacity-100" : "pointer-events-none z-0 opacity-0"
            )}
          >
            <HeroSlidePicture
              slide={slide}
              priority={i === 0}
              forceViewport={previewViewport}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(to top, ${slide.overlayColor || "#003D2E"} 0%, transparent 72%)`,
                opacity: Math.max(0.2, opacity + 0.15),
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor: slide.overlayColor || "#003D2E",
                opacity: opacity * 0.45,
              }}
            />
          </div>
        );
      })}

      <HeroCopy slide={active} />

      {multi && (
        <>
          <div className="absolute right-4 bottom-4 z-20 flex items-center gap-2 sm:right-6 sm:bottom-6">
            <div className="flex items-center gap-1.5 rounded-full bg-forest/55 px-2.5 py-1.5 backdrop-blur-sm">
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  aria-current={i === activeIndex ? "true" : undefined}
                  onClick={() => setIndex(i)}
                  className={cn(
                    "h-2 rounded-full transition-all duration-300",
                    i === activeIndex ? "w-6 bg-ivory" : "w-2 bg-ivory/45 hover:bg-ivory/75"
                  )}
                />
              ))}
              {settings.autoplayEnabled && !reducedMotion && (
                <button
                  type="button"
                  aria-label={paused ? "Play slideshow" : "Pause slideshow"}
                  onClick={() => setPaused((p) => !p)}
                  className="ms-1 flex size-5 items-center justify-center rounded-full text-ivory/85 hover:text-ivory"
                >
                  {paused ? <Play className="size-3" /> : <Pause className="size-3" />}
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => step(-1)}
            className="absolute top-1/2 left-4 z-20 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-forest/45 text-ivory opacity-0 transition-all hover:bg-forest/75 focus-visible:opacity-100 group-hover:opacity-100 md:flex"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => step(1)}
            className="absolute top-1/2 right-4 z-20 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-forest/45 text-ivory opacity-0 transition-all hover:bg-forest/75 focus-visible:opacity-100 group-hover:opacity-100 md:flex"
          >
            <ChevronRight className="size-5" />
          </button>
        </>
      )}

      <p className="sr-only" aria-live="polite">
        Slide {activeIndex + 1} of {count}
      </p>
    </section>
  );
}

function HeroSlidePicture({
  slide,
  priority,
  forceViewport,
}: {
  slide: HeroSlideDTO;
  priority: boolean;
  forceViewport?: "desktop" | "mobile";
}) {
  const desktopPos = `${slide.desktopFocalPoint?.x ?? 50}% ${slide.desktopFocalPoint?.y ?? 50}%`;
  const mobilePos = `${slide.mobileFocalPoint?.x ?? 50}% ${slide.mobileFocalPoint?.y ?? 35}%`;

  const common = {
    alt: slide.imageAlt || slide.heading,
    fill: true,
    sizes: "100vw",
    quality: 90,
    priority,
    loading: priority ? undefined : ("lazy" as const),
  };

  if (forceViewport === "mobile" && slide.mobileImage) {
    const mobile = getImageProps({ ...common, src: slide.mobileImage }).props;
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        {...mobile}
        alt={slide.imageAlt || slide.heading}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: mobilePos }}
      />
    );
  }

  const desktop = getImageProps({ ...common, src: slide.desktopImage }).props;
  const mobile = slide.mobileImage
    ? getImageProps({ ...common, src: slide.mobileImage }).props
    : null;

  return (
    <picture>
      {mobile && !forceViewport && (
        <source media="(max-width: 767px)" srcSet={mobile.srcSet} sizes="100vw" />
      )}
      <img
        {...desktop}
        alt={slide.imageAlt || slide.heading}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: forceViewport === "mobile" ? mobilePos : desktopPos }}
      />
    </picture>
  );
}
