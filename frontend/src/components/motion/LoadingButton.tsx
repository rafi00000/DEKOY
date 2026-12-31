"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/motion/LoadingSpinner";
import { cn } from "@/lib/utils";

export interface LoadingButtonProps extends Omit<ButtonProps, "loading"> {
  isLoading?: boolean;
  isSuccess?: boolean;
  loadingText?: string;
  successText?: string;
}

/**
 * Standardized asynchronous action button that preserves its rendered
 * dimensions across idle, loading, and confirmed states without layout shift.
 */
export function LoadingButton({
  isLoading = false,
  isSuccess = false,
  loadingText,
  successText,
  disabled,
  className,
  children,
  ...props
}: LoadingButtonProps) {
  const showSpinner = isLoading;
  const showSuccess = !isLoading && isSuccess;

  return (
    <Button
      {...props}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn("relative", className)}
    >
      {/* Sizing layer preserves button width when swapping labels */}
      <span
        aria-hidden={showSpinner || showSuccess ? true : undefined}
        className={cn(
          "inline-flex items-center justify-center gap-2",
          (showSpinner || showSuccess) && "invisible"
        )}
      >
        {children}
      </span>

      {showSpinner && (
        <span className="absolute inset-0 inline-flex items-center justify-center gap-2 px-3">
          <LoadingSpinner size="sm" />
          <span>{loadingText ?? children}</span>
        </span>
      )}

      {showSuccess && (
        <span className="absolute inset-0 inline-flex items-center justify-center gap-1.5 px-3">
          <Check className="size-4 shrink-0" aria-hidden="true" />
          <span>{successText ?? children}</span>
        </span>
      )}
    </Button>
  );
}
