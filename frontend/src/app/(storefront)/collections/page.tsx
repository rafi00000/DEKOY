import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCategories, getCollections, getSiteSettings } from "@/services/catalogService";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const brand = settings.storeName?.trim() || "DEKOY";
  return {
    title: "Collections & Categories",
    description: `Explore curated edits and apparel categories from ${brand}.`,
  };
}

export default async function CollectionsIndexPage() {
  const [collections, categories] = await Promise.all([
    getCollections(),
    getCategories(),
  ]);

  if (collections.length === 0 && categories.length === 0) {
    return (
      <div className="page-container py-16">
        <EmptyState
          icon={<Layers className="size-6" />}
          title="No collections published yet"
          description="Check back soon or browse our full catalog."
          action={
            <Button href="/shop" variant="brand" size="pill">
              Browse Shop
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="page-container py-10 md:py-14 space-y-14">
      {collections.length > 0 && (
        <div>
          <p className="eyebrow eyebrow-tick mb-2">Curated Edits</p>
          <h1 className="section-heading text-3xl sm:text-4xl lg:text-5xl">
            Collections
          </h1>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {collections.map((col) => (
              <Link
                key={col.id}
                href={`/collections/${col.slug}`}
                className="group relative isolate block aspect-[3/4] overflow-hidden rounded-2xl bg-forest"
              >
                {col.coverImage && (
                  <Image
                    src={col.coverImage}
                    alt={col.name}
                    fill
                    sizes="(min-width: 1024px) 32vw, (min-width: 640px) 48vw, 100vw"
                    className="object-cover transition-transform duration-[450ms] group-hover:scale-[1.04]"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-forest/85 via-forest/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-ivory">
                  {col.eyebrow && (
                    <p className="eyebrow mb-1.5 text-ivory/75">{col.eyebrow}</p>
                  )}
                  <h2 className="section-heading text-2xl text-ivory">{col.name}</h2>
                  {col.subtitle && (
                    <p className="mt-1.5 text-xs text-ivory/80">{col.subtitle}</p>
                  )}
                  <span className="mt-4 inline-flex h-9 items-center gap-1 rounded-full bg-ivory px-4 text-xs font-semibold text-forest">
                    Explore
                    <ArrowUpRight className="size-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {categories.length > 0 && (
        <div>
          <p className="eyebrow eyebrow-tick mb-2">By Category</p>
          <h2 className="section-heading text-2xl sm:text-3xl">Categories</h2>
          <div className="mt-6 grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/collections/${cat.slug}`}
                className="group rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-bottle"
              >
                <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-subtle">
                  {cat.image && (
                    <Image
                      src={cat.image}
                      alt={cat.imageAlt || cat.name}
                      fill
                      sizes="(min-width: 1024px) 18vw, 45vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  )}
                </div>
                <p className="mt-2.5 text-sm font-semibold text-charcoal">{cat.name}</p>
                <p className="text-xs text-ink-muted">
                  {cat.productCount ?? 0} {cat.productCount === 1 ? "piece" : "pieces"}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
