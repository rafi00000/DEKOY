import type { Metadata } from "next";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "About DEKOY",
  description:
    "Learn about DEKOY — a Dhaka-born contemporary fashion label crafting calm, everyday menswear, womenswear, and essentials.",
};

export default function AboutPage() {
  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <p className="eyebrow eyebrow-tick">Our Story</p>
        <h1 className="section-heading text-4xl sm:text-5xl">
          Calm essentials, tailored for everyday presence.
        </h1>
        <p className="text-base leading-relaxed text-ink-muted">
          Based in Dhaka, Bangladesh, DEKOY was created with a quiet conviction: everyday clothing should feel effortless, breathable, and grounded. Rather than chasing loud seasonal noise, we focus on tactile fabrics, balanced proportions, and our signature Bottle Green and Warm Ivory palette.
        </p>
        <p className="text-base leading-relaxed text-ink-muted">
          We are starting with core menswear staples — heavyweight 420 GSM hoodies, linen-cotton shirts, and structured piqué polos — and thoughtfully expanding into womenswear and versatile everyday layers for everyone.
        </p>
        <div className="pt-4 flex flex-wrap gap-3">
          <Button href="/shop" variant="brand" size="pill">
            Explore the Collection
          </Button>
          <Button href="/contact" variant="brand-outline" size="pill">
            Get in Touch
          </Button>
        </div>
      </div>
    </div>
  );
}
