import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-1 text-2xs font-semibold leading-none transition-colors",
  {
    variants: {
      variant: {
        default: "bg-bottle text-white",
        sage: "bg-sage text-forest",
        sand: "bg-sand text-charcoal",
        ivory: "bg-ivory text-charcoal shadow-[var(--shadow-subtle)]",
        outline: "border border-line-strong text-charcoal",
        destructive: "bg-destructive text-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
