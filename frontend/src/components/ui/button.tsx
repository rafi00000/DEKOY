import * as React from "react";
import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium transition-all duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Storefront rounded pill CTAs
        brand:
          "rounded-full bg-bottle text-white hover:bg-bottle-hover shadow-[var(--shadow-subtle)]",
        "brand-outline":
          "rounded-full border border-line-strong bg-transparent text-charcoal hover:border-bottle hover:bg-sage/45",
        "brand-sage":
          "rounded-full bg-sage text-forest hover:bg-sage/80",
        "hero-primary":
          "rounded-full bg-ivory text-forest hover:bg-white shadow-[var(--shadow-subtle)]",
        "hero-secondary":
          "rounded-full border border-ivory/60 bg-forest/40 text-ivory hover:border-ivory hover:bg-forest/65",
        // Admin / standard UI variants
        default: "rounded-full bg-bottle text-white hover:bg-bottle-hover",
        outline:
          "rounded-full border border-line-strong bg-surface text-charcoal hover:bg-subtle",
        secondary:
          "rounded-full bg-sage text-forest hover:bg-sage/80",
        ghost:
          "rounded-full text-charcoal hover:bg-subtle",
        destructive:
          "rounded-full bg-destructive text-white hover:bg-destructive/90",
        link: "rounded-none text-bottle underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5 text-sm",
        sm: "h-9 px-4 text-xs",
        lg: "h-12 px-7 text-sm font-semibold",
        pill: "h-12 px-6 text-sm font-semibold sm:px-7",
        "pill-sm": "h-9 px-4 text-xs font-semibold",
        "pill-lg": "h-11 px-6 text-sm font-semibold sm:h-14 sm:px-8 sm:text-base",
        icon: "size-11 rounded-full",
        "icon-sm": "size-9 rounded-full",
      },
    },
    defaultVariants: {
      variant: "brand",
      size: "default",
    },
  }
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    href?: string;
    target?: string;
    rel?: string;
  };

export function Button({
  className,
  variant = "brand",
  size,
  asChild = false,
  href,
  ...props
}: ButtonProps) {
  const resolvedSize =
    size ?? (variant?.startsWith("brand") || variant?.startsWith("hero") ? "pill" : "default");

  const classes = cn(buttonVariants({ variant, size: resolvedSize, className }));

  if (href && !asChild) {
    return (
      <Link
        data-slot="button"
        className={classes}
        href={href}
        {...(props as Omit<React.ComponentProps<typeof Link>, "href">)}
      />
    );
  }

  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" className={classes} {...props} />;
}

export { buttonVariants };
