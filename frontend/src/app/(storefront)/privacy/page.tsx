import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How DEKOY handles guest checkout and browser storage data.",
};

export default function PrivacyPage() {
  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl space-y-5">
        <p className="eyebrow eyebrow-tick">Legal</p>
        <h1 className="section-heading text-4xl">Privacy Policy</h1>
        <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
          DEKOY respects your privacy. We do not require customer accounts or store passwords for shoppers. Details submitted during guest checkout (name, phone number, and delivery address) are used solely to fulfill and coordinate your order.
        </p>
        <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
          Your shopping bag and saved wishlist items are stored locally in your browser&apos;s localStorage for convenience and can be cleared anytime.
        </p>
      </div>
    </div>
  );
}
