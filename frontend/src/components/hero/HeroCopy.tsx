"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CALM_EASE, MOTION_DURATION } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { HeroSlideDTO } from "@/types/storefront";

export function HeroCopy({ slide }: { slide: HeroSlideDTO }) {
  const alignClass =
    slide.textAlignment === "center"
      ? "items-center text-center mx-auto"
      : slide.textAlignment === "right"
        ? "items-end text-right ms-auto"
        : "items-start text-left";

  const copyKey = `${slide.id}:${slide.heading}:${slide.primaryCtaLabel}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
        <div className="page-container pb-12 sm:pb-14 lg:pb-18">
          <AnimatePresence mode="wait">
            <motion.div
              key={copyKey}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: MOTION_DURATION.hero, ease: CALM_EASE }}
              style={{ color: slide.textColor || "#F8F7F2" }}
              className={cn(
                "pointer-events-auto flex max-w-2xl flex-col",
                alignClass
              )}
            >
              {slide.eyebrow && (
                <span className="eyebrow mb-3 opacity-85" style={{ color: "inherit" }}>
                  {slide.eyebrow}
                </span>
              )}

              <h1
                className="section-heading whitespace-pre-line text-4xl sm:text-5xl lg:text-6xl"
                style={{ color: "inherit" }}
              >
                {slide.heading}
              </h1>

              {slide.subtitle && (
                <p className="mt-3 line-clamp-2 max-w-lg text-sm leading-relaxed opacity-85 sm:mt-4 sm:line-clamp-none sm:text-base">
                  {slide.subtitle}
                </p>
              )}

              <div
                className={cn(
                  "mt-5 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3",
                  slide.textAlignment === "center" && "justify-center",
                  slide.textAlignment === "right" && "justify-end"
                )}
              >
                <Button
                  href={slide.primaryCtaUrl || "/shop"}
                  variant="hero-primary"
                  size="pill-lg"
                >
                  {slide.primaryCtaLabel || "Shop Now"}
                  <ArrowRight className="size-4" />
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
