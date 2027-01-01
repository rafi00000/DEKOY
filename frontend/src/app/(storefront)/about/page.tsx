import type { Metadata } from "next";
import { getSiteSettings } from "@/services/catalogService";
import { ManagedPage } from "@/components/storefront/ManagedPage";
import { Button } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.about;
  const brand = settings.storeName?.trim() || "DEKOY";
  return content
    ? { title: content.title, description: content.description || undefined }
    : {
        title: `About ${brand}`,
        description: settings.storefrontContent?.siteDescription || undefined,
      };
}

export default async function AboutPage() {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.about;
  if (content) return <ManagedPage content={content} />;

  const brand = settings.storeName?.trim() || "DEKOY";
  const tagline = settings.storefrontContent?.tagline?.trim();
  const location =
    settings.storefrontContent?.location?.trim() ||
    settings.invoiceConfig?.address?.trim();

  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <p className="eyebrow eyebrow-tick">Our Story</p>
        <h1 className="section-heading text-4xl sm:text-5xl">
          {tagline || `About ${brand}`}
        </h1>
        {location && (
          <p className="text-base leading-relaxed text-ink-muted">{location}</p>
        )}
        <p className="text-sm text-ink-muted">
          Our brand story is being updated. Explore our catalog or reach out to our team directly.
        </p>
        <div className="flex flex-wrap gap-3 pt-4">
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
