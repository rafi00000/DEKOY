import type { Metadata } from "next";
import { ArrowUpRight, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getSiteSettings } from "@/services/catalogService";
import { ManagedPage } from "@/components/storefront/ManagedPage";
import { Button } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.contact;
  const brand = settings.storeName?.trim() || "DEKOY";
  return content
    ? { title: content.title, description: content.description || undefined }
    : {
        title: "Contact Us",
        description: `Reach ${brand} support via our official channels.`,
      };
}

export default async function ContactPage() {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.contact;
  if (content) return <ManagedPage content={content} />;

  const brand = settings.storeName?.trim() || "DEKOY";
  const location =
    settings.storefrontContent?.location?.trim() ||
    settings.invoiceConfig?.address?.trim() ||
    "";
  const hasContactDetails = Boolean(
    settings.facebookUrl ||
      settings.instagramUrl ||
      settings.supportPhone ||
      settings.supportEmail ||
      location
  );

  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow eyebrow-tick mb-2">Direct Support</p>
        <h1 className="section-heading text-4xl sm:text-5xl">Contact {brand}</h1>
        <p className="mt-3 text-base text-ink-muted">
          Have a question about sizing, products, or an order? Reach our support team directly.
        </p>

        {!hasContactDetails ? (
          <p className="mt-6 text-sm text-ink-muted">
            Contact details are currently unavailable.
          </p>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {(settings.facebookUrl || settings.instagramUrl) && (
              <div className="rounded-2xl border border-line bg-surface p-6">
                <MessageCircle className="size-5 text-bottle" />
                <h2 className="mt-3 text-base font-semibold text-charcoal">
                  Social Channels
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Message us directly for order updates and product assistance.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {settings.facebookUrl && (
                    <Button
                      href={settings.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="brand"
                      size="pill-sm"
                    >
                      Message on Facebook
                    </Button>
                  )}
                  {settings.instagramUrl && (
                    <Button
                      href={settings.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="brand-outline"
                      size="pill-sm"
                    >
                      <ArrowUpRight className="size-3.5" />
                      Instagram
                    </Button>
                  )}
                </div>
              </div>
            )}

            {(settings.supportPhone || settings.supportEmail || location) && (
              <div className="space-y-3 rounded-2xl border border-line bg-surface p-6">
                {settings.supportPhone && (
                  <div className="flex items-center gap-2.5 text-sm">
                    <Phone className="size-4 text-bottle" />
                    <a
                      href={`tel:${settings.supportPhone.replace(/[^+\d]/g, "")}`}
                      className="font-semibold hover:text-bottle"
                    >
                      {settings.supportPhone}
                    </a>
                  </div>
                )}
                {settings.supportEmail && (
                  <div className="flex items-center gap-2.5 text-sm">
                    <Mail className="size-4 text-bottle" />
                    <a
                      href={`mailto:${settings.supportEmail}`}
                      className="font-semibold hover:text-bottle"
                    >
                      {settings.supportEmail}
                    </a>
                  </div>
                )}
                {location && (
                  <div className="flex items-center gap-2.5 text-sm text-ink-muted">
                    <MapPin className="size-4 text-bottle" />
                    <span>{location}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
