import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shipping & Returns",
  description: "DEKOY delivery timelines, Cash on Delivery, and 7-day exchange policy.",
};

export default function ShippingReturnsPage() {
  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <p className="eyebrow eyebrow-tick">Policies</p>
        <h1 className="section-heading text-4xl">Shipping & Returns</h1>
        <div className="space-y-4 text-sm leading-relaxed text-ink-muted sm:text-base">
          <p>
            <strong className="text-charcoal">Delivery Coverage:</strong> We deliver across Dhaka and all districts in Bangladesh via Cash on Delivery (COD). Delivery timelines and any applicable courier charges are confirmed prior to dispatch.
          </p>
          <p>
            <strong className="text-charcoal">7-Day Easy Exchanges:</strong> If your garment does not fit as expected, you may request a size exchange within 7 days of receiving your parcel, provided the item is unworn, unwashed, and has original tags intact.
          </p>
          <p>
            <strong className="text-charcoal">Support:</strong> Reach us anytime at{" "}
            <span className="font-semibold text-charcoal">01799-093453</span> or{" "}
            <span className="font-semibold text-charcoal">dekoybd@gmail.com</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
