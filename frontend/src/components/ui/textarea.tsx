import * as React from "react";
import { cn } from "@/lib/utils";

export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-24 w-full rounded-[12px] border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-charcoal transition-colors duration-[180ms] placeholder:text-ink-muted/70 focus-visible:border-bottle focus-visible:ring-2 focus-visible:ring-bottle/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  );
}
