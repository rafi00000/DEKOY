import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "DEKOY terms and conditions for browsing and ordering.",
};

export default function TermsPage() {
  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl space-y-5">
        <p className="eyebrow eyebrow-tick">Legal</p>
        <h1 className="section-heading text-4xl">Terms of Service</h1>
        <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
          All prices on DEKOY are listed in Bangladeshi Taka (BDT). Product availability is subject to stock at the time of order confirmation. We reserve the right to update product descriptions, pricing, and availability without prior notice.
        </p>
      </div>
    </div>
  );
}
