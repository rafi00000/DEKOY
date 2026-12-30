import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BrandStory() {
  return (
    <section className="section-y">
      <div className="page-container">
        <div className="grid items-center gap-8 overflow-hidden rounded-3xl bg-sand/75 p-6 sm:p-10 lg:grid-cols-12 lg:gap-12 lg:p-14">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-subtle lg:col-span-5">
            <Image
              src="https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=1000&q=85"
              alt="DEKOY folded cotton and linen garments in warm studio light"
              fill
              sizes="(min-width: 1024px) 38vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="lg:col-span-7">
            <p className="eyebrow eyebrow-tick mb-3">Our Ethos</p>
            <h2 className="section-heading text-3xl sm:text-4xl">
              Designed for calm, everyday presence.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
              Born in Dhaka, DEKOY focuses on enduring silhouettes over fleeting noise. We start with menswear staples — hoodies, shirts, and polos — while expanding thoughtfully into womenswear and everyday essentials crafted from breathable, tactile fabrics.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button href="/about" variant="brand" size="pill" className="group">
                Read Our Story
                <ArrowRight className="cta-arrow size-4" />
              </Button>
              <Button href="/faq" variant="brand-outline" size="pill">
                Sizing & Care FAQ
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
