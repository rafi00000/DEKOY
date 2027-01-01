import type { Metadata } from "next";
import { getSiteSettings } from "@/services/catalogService";
import { ManagedPage } from "@/components/storefront/ManagedPage";
import { Button } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.terms;
  return content
    ? { title: content.title, description: content.description || undefined }
    : {
        title: "Terms of Service",
        description: "Store terms and conditions for browsing and ordering.",
      };
}

export default async function TermsPage() {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.terms;
  if (content) return <ManagedPage content={content} />;

  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl space-y-5">
        <p className="eyebrow eyebrow-tick">Legal</p>
        <h1 className="section-heading text-4xl">Terms of Service</h1>
        <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
          Our terms of service have not been published yet. Please contact support if you have any questions before placing an order.
        </p>
        <div className="pt-2">
          <Button href="/contact" variant="brand-outline" size="pill">
            Contact Support
          </Button>
        </div>
      </div>
    </div>
  );
}
