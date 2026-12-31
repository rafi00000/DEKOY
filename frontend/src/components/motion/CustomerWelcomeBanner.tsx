"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { DEKOY_EASE, MOTION_DURATIONS } from "@/lib/motionPresets";
import { cn } from "@/lib/utils";

/**
 * Subtle fade-up wrapper (250-350ms, 10px travel) for the authenticated
 * customer welcome greeting inside /account — never a fullscreen splash.
 */
export function CustomerWelcomeBanner({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: prefersReducedMotion ? 0.01 : MOTION_DURATIONS.sectionReveal,
        ease: DEKOY_EASE,
      }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}
