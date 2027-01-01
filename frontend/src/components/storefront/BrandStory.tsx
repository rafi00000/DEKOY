import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StorefrontPageContent } from "@/types/storefront";

export function BrandStory({
  content,
  image,
  storeName = "DEKOY",
}: {
  content?: StorefrontPageContent | null;
  image?: string;
  storeName?: string;
}) {
  const title = content?.title?.trim();
  const excerpt = content?.description?.trim() || content?.body?.trim().slice(0, 260);
  const imageRef = image?.trim();

  if (!title && !excerpt && !imageRef) {
    return null;
  }

  return (
    <section className="section-y">
      <div className="page-container">
        <div className="grid items-center gap-8 overflow-hidden rounded-3xl bg-sand/75 p-6 sm:p-10 lg:grid-cols-12 lg:gap-12 lg:p-14">
          {imageRef && (
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-subtle lg:col-span-5">
              <Image
                src={imageRef}
                alt={title || `${storeName} brand story`}
                fill
                sizes="(min-width: 1024px) 38vw, 100vw"
                className="object-cover"
              />
            </div>
          )}
          <div className={imageRef ? "lg:col-span-7" : "lg:col-span-12"}>
            <p className="eyebrow eyebrow-tick mb-3">Our Ethos</p>
            <h2 className="section-heading text-3xl sm:text-4xl">
              {title || `About ${storeName}`}
            </h2>
            {excerpt && (
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
                {excerpt}
              </p>
            )}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button href="/about" variant="brand" size="pill" className="group">
                Read Our Story
                <ArrowRight className="cta-arrow size-4" />
              </Button>
              <Button href="/faq" variant="brand-outline" size="pill">
                Sizing &amp; Care FAQ
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
