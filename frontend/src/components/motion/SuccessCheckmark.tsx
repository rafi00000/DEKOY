"use client";

import { motion, useReducedMotion } from "motion/react";
import { DEKOY_EASE, MOTION_DURATIONS } from "@/lib/motionPresets";
import { cn } from "@/lib/utils";

export interface SuccessCheckmarkProps {
  className?: string;
  size?: number;
  label?: string;
}

/**
 * Minimal Bottle Green circular checkmark stroke animation (500-700ms)
 * for verified order confirmations — zero confetti or bounce.
 */
export function SuccessCheckmark({
  className,
  size = 64,
  label = "Order confirmed",
}: SuccessCheckmarkProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      role="img"
      aria-label={label}
      initial={prefersReducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        duration: prefersReducedMotion ? 0.01 : 0.32,
        ease: DEKOY_EASE,
      }}
      style={{ width: size, height: size }}
      className={cn(
        "relative flex items-center justify-center rounded-full bg-sage/70 text-bottle",
        className
      )}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <motion.circle
          cx="32"
          cy="32"
          r="28"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.35 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{
            duration: prefersReducedMotion ? 0.01 : MOTION_DURATIONS.successCheck * 0.65,
            ease: DEKOY_EASE,
          }}
        />
        <motion.path
          d="M21.5 33.2L28.5 40.2L43 24.5"
          stroke="currentColor"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={prefersReducedMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{
            delay: prefersReducedMotion ? 0 : 0.22,
            duration: prefersReducedMotion ? 0.01 : MOTION_DURATIONS.successCheck * 0.58,
            ease: DEKOY_EASE,
          }}
        />
      </svg>
    </motion.div>
  );
}
