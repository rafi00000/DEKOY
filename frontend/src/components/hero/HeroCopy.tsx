"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CALM_EASE, MOTION_DURATION } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { HeroSlideDTO } from "@/types/storefront";

export function HeroCopy({
  slide,
  layout = "split",
}: {
  slide: HeroSlideDTO;
  layout?: "split" | "full";
}) {
  const alignClass =
    slide.textAlignment === "center"
      ? "items-center text-center mx-auto"
      : slide.textAlignment === "right"
        ? "items-end text-right ms-auto"
        : "items-start text-left";

  const copyKey = `${slide.id}:${slide.heading}:${slide.primaryCtaLabel}`;

  if (layout === "split") {
    return (
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={copyKey}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: MOTION_DURATION.heroText, ease: CALM_EASE }}
            className={cn("flex max-w-xl flex-col", alignClass)}
          >
            {slide.eyebrow && (
              <span className="eyebrow eyebrow-tick mb-3.5 text-forest/80">
                {slide.eyebrow}
              </span>
            )}

            <h1 className="hero-heading whitespace-pre-line text-charcoal">
              {slide.heading}
            </h1>

            {slide.subtitle && (
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-muted sm:mt-5 sm:text-lg">
                {slide.subtitle}
              </p>
            )}

            <div
              className={cn(
                "mt-6 flex flex-wrap items-center gap-3 sm:mt-8",
                slide.textAlignment === "center" && "justify-center",
                slide.textAlignment === "right" && "justify-end"
              )}
            >
              <Button
                href={slide.primaryCtaUrl || "/shop"}
                variant="brand"
                size="pill-lg"
                className="group"
              >
                {slide.primaryCtaLabel || "Shop Now"}
                <ArrowRight className="cta-arrow size-4" />
              </Button>

              {slide.secondaryCtaLabel && slide.secondaryCtaUrl && (
                <Button
                  href={slide.secondaryCtaUrl}
                  variant="brand-outline"
                  size="pill-lg"
                >
                  {slide.secondaryCtaLabel}
                </Button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </MotionConfig>
    );
  }

  // Full-width overlay copy
  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
        <div className="page-container pb-12 sm:pb-14 lg:pb-16">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={copyKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: MOTION_DURATION.heroText, ease: CALM_EASE }}
              style={{ color: slide.textColor || "#F8F7F2" }}
              className={cn(
                "pointer-events-auto flex max-w-2xl flex-col",
                alignClass
              )}
            >
              {slide.eyebrow && (
                <span className="eyebrow mb-3 opacity-90" style={{ color: "inherit" }}>
                  {slide.eyebrow}
                </span>
              )}

              <h1
                className="hero-heading whitespace-pre-line"
                style={{ color: "inherit" }}
              >
                {slide.heading}
              </h1>

              {slide.subtitle && (
                <p className="mt-3.5 max-w-lg text-[15px] leading-relaxed opacity-90 sm:mt-4 sm:text-lg">
                  {slide.subtitle}
                </p>
              )}

              <div
                className={cn(
                  "mt-6 flex flex-wrap items-center gap-3 sm:mt-8",
                  slide.textAlignment === "center" && "justify-center",
                  slide.textAlignment === "right" && "justify-end"
                )}
              >
                <Button
                  href={slide.primaryCtaUrl || "/shop"}
                  variant="hero-primary"
                  size="pill-lg"
                  className="group"
                >
                  {slide.primaryCtaLabel || "Shop Now"}
                  <ArrowRight className="cta-arrow size-4" />
                </Button>

                {slide.secondaryCtaLabel && slide.secondaryCtaUrl && (
                  <Button
                    href={slide.secondaryCtaUrl}
                    variant="hero-secondary"
                    size="pill-lg"
                  >
                    {slide.secondaryCtaLabel}
                  </Button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}
