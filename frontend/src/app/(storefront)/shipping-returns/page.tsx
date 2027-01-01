import type { Metadata } from "next";
import { getSiteSettings } from "@/services/catalogService";
import { ManagedPage } from "@/components/storefront/ManagedPage";
import { formatMoney } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.shipping;
  return content
    ? { title: content.title, description: content.description || undefined }
    : {
        title: "Shipping & Returns",
        description: "Delivery zones, timelines, return policy, and cancellation guidelines.",
      };
}

export default async function ShippingReturnsPage() {
  const settings = await getSiteSettings();
  const content = settings.storefrontContent?.pages?.shipping;
  if (content) return <ManagedPage content={content} />;

  const zones = (settings.deliveryZones ?? []).filter((z) => z.isActive !== false);
  const paymentMethods = (settings.paymentMethods ?? []).filter((m) => m.isActive);
  const freeThreshold = settings.freeDeliveryThresholdMinor ?? 0;

  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <p className="eyebrow eyebrow-tick">Policies</p>
        <h1 className="section-heading text-4xl">Shipping &amp; Returns</h1>

        <div className="space-y-5 text-sm leading-relaxed text-ink-muted sm:text-base">
          {zones.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-lg font-semibold text-charcoal">Delivery Zones &amp; Charges</h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
                {zones.map((zone) => (
                  <li
                    key={zone.name}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-charcoal">{zone.name}</p>
                      {zone.estimatedDays && (
                        <p className="text-xs text-ink-muted">
                          Estimated delivery: {zone.estimatedDays}
                        </p>
                      )}
                    </div>
                    <span className="font-semibold text-bottle">
                      {zone.feeMinor === 0 ? "Free" : formatMoney(zone.feeMinor)}
                    </span>
                  </li>
                ))}
              </ul>
              {freeThreshold > 0 && (
                <p className="text-sm font-medium text-bottle">
                  Complimentary delivery on orders over {formatMoney(freeThreshold)}.
                </p>
              )}
            </section>
          )}

          {paymentMethods.length > 0 && (
            <section className="space-y-1.5">
              <h2 className="text-lg font-semibold text-charcoal">Payment Methods</h2>
              {paymentMethods.map((method) => (
                <p key={method.code}>
                  <strong className="text-charcoal">{method.label}:</strong>{" "}
                  {method.description}
                </p>
              ))}
            </section>
          )}

          {settings.returnPolicy && (
            <section className="space-y-1.5">
              <h2 className="text-lg font-semibold text-charcoal">Returns &amp; Exchanges</h2>
              <p className="whitespace-pre-line">{settings.returnPolicy}</p>
            </section>
          )}

          {settings.cancellationPolicy && (
            <section className="space-y-1.5">
              <h2 className="text-lg font-semibold text-charcoal">Cancellations</h2>
              <p className="whitespace-pre-line">{settings.cancellationPolicy}</p>
            </section>
          )}

          {settings.supportEnabled && (settings.supportPhone || settings.supportEmail) && (
            <p className="border-t border-line pt-4 text-sm">
              <strong className="text-charcoal">Support:</strong>{" "}
              {settings.supportPhone && (
                <a
                  href={`tel:${settings.supportPhone.replace(/[^+\d]/g, "")}`}
                  className="font-semibold text-charcoal hover:text-bottle"
                >
                  {settings.supportPhone}
                </a>
              )}
              {settings.supportPhone && settings.supportEmail && " · "}
              {settings.supportEmail && (
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="font-semibold text-charcoal hover:text-bottle"
                >
                  {settings.supportEmail}
                </a>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
