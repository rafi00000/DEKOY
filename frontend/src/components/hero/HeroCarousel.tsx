"use client";

import { getImageProps } from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { HeroCopy } from "@/components/hero/HeroCopy";
import { HeroFallback } from "@/components/hero/HeroFallback";
import { cn } from "@/lib/utils";
import type { HeroSettingsDTO, HeroSlideDTO } from "@/types/storefront";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
  };
}

export function HeroCarousel({
  slides,
  settings,
  previewViewport,
  storeName,
  location,
}: {
  slides: HeroSlideDTO[];
  settings: HeroSettingsDTO;
  /** Used in Admin CMS preview to force mobile or desktop frame aspect */
  previewViewport?: "desktop" | "mobile";
  storeName?: string;
  location?: string;
}) {
  const reducedMotion = useSyncExternalStore(
    subscribeMedia(REDUCED_MOTION_QUERY),
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false
  );

  const isMobileViewport = useSyncExternalStore(
    subscribeMedia(MOBILE_QUERY),
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false
  );

  const isMobile =
    previewViewport === "mobile"
      ? true
      : previewViewport === "desktop"
        ? false
        : isMobileViewport;

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = slides.length;
  const activeIndex = count > 0 ? index % count : 0;
  const multi = count > 1;
  const layout: "split" | "full" = settings.layout === "full" ? "full" : "split";

  const step = useCallback(
    (delta: 1 | -1) => {
      if (count <= 1) return;
      setUserInteracted(true);
      setIndex((i) => (i + delta + count) % count);
    },
    [count]
  );

  const goTo = useCallback((idx: number) => {
    setUserInteracted(true);
    setIndex(idx);
  }, []);

  // Baymard & Section 8: Autoplay disabled on mobile; optional on desktop (7-10s default)
  const autoplayActive =
    multi &&
    !isMobile &&
    settings.autoplayEnabled &&
    !paused &&
    !userInteracted &&
    !reducedMotion;

  useEffect(() => {
    if (!autoplayActive) return;
    const interval = Math.min(12000, Math.max(4000, settings.autoplayIntervalMs || 8000));
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        setIndex((i) => (i + 1) % count);
      }
    }, interval);
    return () => clearInterval(timer);
  }, [autoplayActive, settings.autoplayIntervalMs, count]);

  if (!settings.isEnabled) {
    return null;
  }

  if (count === 0) {
    if (!settings.fallbackHeading?.trim()) return null;
    return (
      <HeroFallback
        settings={settings}
        storeName={storeName}
        location={location}
      />
    );
  }

  const active = slides[activeIndex];

  const interactionHandlers = {
    onMouseEnter: () => setPaused(true),
    onMouseLeave: () => setPaused(false),
    onFocus: () => setPaused(true),
    onBlur: () => setPaused(false),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!multi) return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    },
    onTouchStart: (e: React.TouchEvent) => {
      touchStartX.current = e.touches[0]?.clientX ?? null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (!multi || touchStartX.current === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      touchStartX.current = null;
    },
  };

  // ---------- Layout 1: Editorial Split (Default) ----------
  if (layout === "split") {
    return (
      <section
        aria-roledescription={multi ? "carousel" : undefined}
        aria-label="Featured campaign"
        tabIndex={multi ? 0 : undefined}
        {...interactionHandlers}
        className="relative border-b border-line bg-ivory text-charcoal outline-none"
      >
        <div className="page-container">
          <div
            className={cn(
              "grid items-center gap-6 py-6 sm:py-8 lg:grid-cols-12 lg:gap-10 lg:py-10",
              previewViewport === "mobile" && "!grid-cols-1 !py-4",
              previewViewport === "desktop" && "lg:min-h-[580px] lg:max-h-[680px]"
            )}
          >
            {/* Copy column (2nd on mobile so visual leads, 1st on desktop) */}
            <div
              className={cn(
                "order-2 flex flex-col justify-center lg:order-1 lg:col-span-6 lg:py-8",
                previewViewport === "mobile" && "!order-2"
              )}
            >
              <HeroCopy slide={active} layout="split" />

              {multi && (
                <div className="mt-7 flex items-center gap-3">
                  <div className="flex items-center gap-0.5">
                    {slides.map((s, i) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Go to slide ${i + 1}`}
                        aria-current={i === activeIndex ? "true" : undefined}
                        onClick={() => goTo(i)}
                        className="flex min-h-10 min-w-7 items-center justify-center px-1"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "block h-2 rounded-full transition-opacity duration-200",
                            i === activeIndex
                              ? "w-7 bg-bottle opacity-100"
                              : "w-2 bg-charcoal opacity-25 hover:opacity-60"
                          )}
                        />
                      </button>
                    ))}
                  </div>

                  <div className="ms-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={() => step(-1)}
                      className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface text-charcoal transition-colors duration-[180ms] hover:border-bottle hover:bg-sage/40"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={() => step(1)}
                      className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface text-charcoal transition-colors duration-[180ms] hover:border-bottle hover:bg-sage/40"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                    {!isMobile && settings.autoplayEnabled && !reducedMotion && (
                      <button
                        type="button"
                        aria-label={paused || userInteracted ? "Play slideshow" : "Pause slideshow"}
                        onClick={() => {
                          if (userInteracted) {
                            setUserInteracted(false);
                            setPaused(false);
                          } else {
                            setPaused((p) => !p);
                          }
                        }}
                        className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface text-charcoal transition-colors duration-[180ms] hover:border-bottle hover:bg-sage/40"
                      >
                        {paused || userInteracted ? (
                          <Play className="size-3.5" />
                        ) : (
                          <Pause className="size-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Editorial Media Column (zero head-cropping, clean 16px editorial frame) */}
            <div
              className={cn(
                "relative order-1 aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-subtle sm:aspect-[16/11] lg:order-2 lg:col-span-6 lg:aspect-auto lg:h-[min(68svh,620px)] lg:min-h-[520px]",
                previewViewport === "mobile" && "!order-1 !aspect-[4/3]"
              )}
            >
              {slides.map((slide, i) => {
                const shown = i === activeIndex;
                return (
                  <div
                    key={slide.id}
                    role="group"
                    aria-roledescription={multi ? "slide" : undefined}
                    aria-label={multi ? `Slide ${i + 1} of ${count}` : undefined}
                    aria-hidden={!shown}
                    className={cn(
                      "absolute inset-0 transition-opacity duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
                      shown ? "z-[1] opacity-100" : "pointer-events-none z-0 opacity-0"
                    )}
                  >
                    <HeroSlidePicture
                      slide={slide}
                      priority={i === 0}
                      forceViewport={previewViewport}
                      defaultFocalY={22}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {multi && (
          <p className="sr-only" aria-live="polite">
            Slide {activeIndex + 1} of {count}
          </p>
        )}
      </section>
    );
  }

  // ---------- Layout 2: Full-Width Editorial Image ----------
  const containerAspect =
    previewViewport === "mobile"
      ? "h-[520px] w-full"
      : previewViewport === "desktop"
        ? "h-[600px] w-full"
        : "h-[min(72svh,560px)] min-h-[480px] w-full md:h-[min(78svh,680px)] md:min-h-[560px]";

  return (
    <section
      aria-roledescription={multi ? "carousel" : undefined}
      aria-label="Featured campaign"
      tabIndex={multi ? 0 : undefined}
      {...interactionHandlers}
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
            aria-roledescription={multi ? "slide" : undefined}
            aria-label={multi ? `Slide ${i + 1} of ${count}` : undefined}
            aria-hidden={!shown}
            className={cn(
              "absolute inset-0 transition-opacity duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
              shown ? "z-[1] opacity-100" : "pointer-events-none z-0 opacity-0"
            )}
          >
            <HeroSlidePicture
              slide={slide}
              priority={i === 0}
              forceViewport={previewViewport}
              defaultFocalY={22}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(to top, ${slide.overlayColor || "#003D2E"} 0%, rgba(0,61,46,0.35) 52%, transparent 88%)`,
                opacity: Math.max(0.42, opacity + 0.18),
              }}
            />
          </div>
        );
      })}

      <HeroCopy slide={active} layout="full" />

      {multi && (
        <>
          <div className="absolute right-4 bottom-4 z-20 flex items-center gap-2 sm:right-6 sm:bottom-6">
            <div className="flex items-center gap-0.5 rounded-full bg-forest/65 px-2 py-0.5 backdrop-blur-sm">
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  aria-current={i === activeIndex ? "true" : undefined}
                  onClick={() => goTo(i)}
                  className="flex min-h-10 min-w-7 items-center justify-center px-1"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block h-2 rounded-full transition-opacity duration-200",
                      i === activeIndex
                        ? "w-6 bg-ivory opacity-100"
                        : "w-2 bg-ivory opacity-45 hover:opacity-75"
                    )}
                  />
                </button>
              ))}
              {!isMobile && settings.autoplayEnabled && !reducedMotion && (
                <button
                  type="button"
                  aria-label={paused || userInteracted ? "Play slideshow" : "Pause slideshow"}
                  onClick={() => {
                    if (userInteracted) {
                      setUserInteracted(false);
                      setPaused(false);
                    } else {
                      setPaused((p) => !p);
                    }
                  }}
                  className="ms-1 flex size-6 items-center justify-center rounded-full text-ivory/90 hover:text-ivory"
                >
                  {paused || userInteracted ? (
                    <Play className="size-3" />
                  ) : (
                    <Pause className="size-3" />
                  )}
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => step(-1)}
            className="absolute top-1/2 left-4 z-20 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-forest/55 text-ivory transition-all duration-[180ms] hover:bg-forest/80 md:flex"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => step(1)}
            className="absolute top-1/2 right-4 z-20 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-forest/55 text-ivory transition-all duration-[180ms] hover:bg-forest/80 md:flex"
          >
            <ChevronRight className="size-5" />
          </button>
        </>
      )}

      {multi && (
        <p className="sr-only" aria-live="polite">
          Slide {activeIndex + 1} of {count}
        </p>
      )}
    </section>
  );
}

function HeroSlidePicture({
  slide,
  priority,
  forceViewport,
  defaultFocalY = 25,
}: {
  slide: HeroSlideDTO;
  priority: boolean;
  forceViewport?: "desktop" | "mobile";
  defaultFocalY?: number;
}) {
  const desktopPos = `${slide.desktopFocalPoint?.x ?? 50}% ${slide.desktopFocalPoint?.y ?? defaultFocalY}%`;
  const mobilePos = `${slide.mobileFocalPoint?.x ?? 50}% ${slide.mobileFocalPoint?.y ?? defaultFocalY}%`;

  const common = {
    alt: slide.imageAlt || slide.heading,
    fill: true,
    sizes: "(min-width: 1024px) 55vw, 100vw",
    quality: 88,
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
        width={1080}
        height={1350}
        fetchPriority={priority ? "high" : "auto"}
        decoding={priority ? "sync" : "async"}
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
        width={1200}
        height={900}
        fetchPriority={priority ? "high" : "auto"}
        decoding={priority ? "sync" : "async"}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: forceViewport === "mobile" ? mobilePos : desktopPos }}
      />
    </picture>
  );
}
