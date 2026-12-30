import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Reach DEKOY in Dhaka via Facebook, phone, or email.",
};

export default function ContactPage() {
  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow eyebrow-tick mb-2">Direct Support</p>
        <h1 className="section-heading text-4xl sm:text-5xl">Contact DEKOY</h1>
        <p className="mt-3 text-base text-ink-muted">
          Have a question about sizing, fabric care, or Cash on Delivery? Reach our Dhaka team directly.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-6">
            <MessageCircle className="size-5 text-bottle" />
            <h2 className="mt-3 text-base font-semibold text-charcoal">
              Facebook Messenger
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Fastest response for order updates and sizing help.
            </p>
            <Button
              href={SITE_CONFIG.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="brand"
              size="pill-sm"
              className="mt-4"
            >
              Message on Facebook
            </Button>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-sm">
              <Phone className="size-4 text-bottle" />
              <a href={`tel:${SITE_CONFIG.phone.replace(/[^+\d]/g, "")}`} className="font-semibold hover:text-bottle">
                {SITE_CONFIG.phone}
              </a>
            </div>
            <div className="flex items-center gap-2.5 text-sm">
              <Mail className="size-4 text-bottle" />
              <a href={`mailto:${SITE_CONFIG.email}`} className="font-semibold hover:text-bottle">
                {SITE_CONFIG.email}
              </a>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-ink-muted">
              <MapPin className="size-4 text-bottle" />
              <span>{SITE_CONFIG.location}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
