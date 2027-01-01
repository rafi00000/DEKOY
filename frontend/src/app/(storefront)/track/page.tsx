import { Suspense } from "react";
import type { Metadata } from "next";
import { TrackOrderClient } from "@/components/checkout/TrackOrderClient";
import { getSiteSettings } from "@/services/catalogService";

export const metadata: Metadata = {
  title: "Track Order",
  description: "Track your order delivery progress in real time.",
};

export default async function TrackOrderPage() {
  const settings = await getSiteSettings();

  return (
    <Suspense
      fallback={
        <div className="page-container py-16 text-center text-sm text-ink-muted">
          Loading order tracker...
        </div>
      }
    >
      <TrackOrderClient
        storeName={settings.storeName}
        supportEnabled={settings.supportEnabled}
        supportPhone={settings.supportPhone}
        facebookUrl={settings.facebookUrl}
      />
    </Suspense>
  );
}
