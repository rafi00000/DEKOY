import { Suspense } from "react";
import type { Metadata } from "next";
import { TrackOrderClient } from "@/components/checkout/TrackOrderClient";

export const metadata: Metadata = {
  title: "Track Order",
  description: "Track your DEKOY order delivery progress in real time.",
};

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="page-container py-16 text-center text-sm text-ink-muted">
          Loading order tracker...
        </div>
      }
    >
      <TrackOrderClient />
    </Suspense>
  );
}
