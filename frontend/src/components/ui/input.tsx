import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({
  className,
  type,
  ...props
}: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3.5 py-2 text-sm text-charcoal transition-colors duration-[180ms] placeholder:text-ink-muted/70 focus-visible:border-bottle focus-visible:ring-2 focus-visible:ring-bottle/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20",
        className
      )}
      {...props}
    />
  );
}
