import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { getSiteSettings } from "@/services/catalogService";

export const metadata: Metadata = {
  title: "Checkout",
};

export default async function CheckoutPage() {
  const settings = await getSiteSettings();
  return (
    <Suspense
      fallback={
        <div className="page-container py-16 text-center text-sm text-ink-muted">
          Loading checkout...
        </div>
      }
    >
      <CheckoutClient
        deliveryZones={settings.deliveryZones}
        paymentMethods={settings.paymentMethods}
        freeDeliveryThresholdMinor={settings.freeDeliveryThresholdMinor ?? 0}
      />
    </Suspense>
  );
}
