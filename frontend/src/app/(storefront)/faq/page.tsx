import type { Metadata } from "next";
import { getSiteSettings } from "@/services/catalogService";
import { ManagedPage } from "@/components/storefront/ManagedPage";
import { Button } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.faq;
  return content
    ? { title: content.title, description: content.description || undefined }
    : {
        title: "FAQ",
        description: "Frequently asked questions about sizing, orders, and delivery.",
      };
}

export default async function FaqPage() {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.faq;
  if (content) return <ManagedPage content={content} />;

  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-2xl space-y-5">
        <p className="eyebrow eyebrow-tick mb-2">Help Center</p>
        <h1 className="section-heading text-4xl">Frequently Asked Questions</h1>
        <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
          FAQ entries have not been published yet. For questions about orders, sizing, or delivery, please contact our support team.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button href="/contact" variant="brand" size="pill">
            Contact Support
          </Button>
          <Button href="/shipping-returns" variant="brand-outline" size="pill">
            Shipping &amp; Returns
          </Button>
        </div>
      </div>
    </div>
  );
}
