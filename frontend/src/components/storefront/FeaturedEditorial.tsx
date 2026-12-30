import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function FeaturedEditorial() {
  return (
    <section className="section-y">
      <div className="page-container">
        <div className="on-forest grid items-center gap-8 overflow-hidden rounded-3xl p-6 sm:p-10 lg:grid-cols-12 lg:gap-12 lg:p-14">
          <div className="lg:col-span-6">
            <p className="eyebrow mb-3 text-ivory/75">Signature Capsule</p>
            <h2 className="section-heading text-3xl text-ivory sm:text-4xl lg:text-5xl">
              The Bottle Green Edit
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-ivory/80 sm:text-base">
              Anchored by our signature Bottle Green palette — heavyweight combed cotton hoodies, airy linen-cotton shirts, and structured piqué polos designed to move effortlessly through Dhaka&apos;s seasons.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button href="/collections/bottle-green-edit" variant="hero-primary" size="pill" className="group">
                Explore the Edit
                <ArrowRight className="cta-arrow size-4" />
              </Button>
              <Button href="/shop" variant="hero-secondary" size="pill">
                Shop All
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-6">
            <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-forest-elevated">
              <Image
                src="https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=900&q=85"
                alt="DEKOY Bottle Green Edit menswear look"
                fill
                sizes="(min-width: 1024px) 22vw, 45vw"
                className="object-cover"
              />
            </div>
            <div className="relative mt-6 aspect-[3/4] overflow-hidden rounded-2xl bg-forest-elevated">
              <Image
                src="https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85"
                alt="DEKOY breathable cotton shirt detail"
                fill
                sizes="(min-width: 1024px) 22vw, 45vw"
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
