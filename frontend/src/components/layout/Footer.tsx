import Link from "next/link";
import { ArrowUpRight, Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/Logo";
import { SITE_CONFIG } from "@/config/site";
import type { CategoryDTO, SiteSettingsDTO } from "@/types/storefront";

const colTitle = "text-sm font-semibold text-ivory";
const colLink =
  "inline-flex min-h-10 items-center text-sm text-ivory/75 transition-colors hover:text-ivory";

export function Footer({
  categories,
  settings,
}: {
  categories: CategoryDTO[];
  settings: SiteSettingsDTO;
}) {
  return (
    <footer className="on-forest mt-auto overflow-hidden">
      {/* Support conversion card */}
      <div className="page-container pt-14 md:pt-20">
        <div className="flex flex-col gap-6 rounded-3xl bg-forest-elevated p-7 sm:p-10 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="eyebrow mb-2 text-ivory/75">Direct Support</p>
            <h2 className="section-heading text-2xl text-ivory sm:text-3xl md:text-4xl">
              Need help with sizing or an order?
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-ivory/80 md:text-base">
              Reach our Dhaka studio directly on Facebook or phone — we&apos;re happy to help with measurements, fabric details, and Cash on Delivery updates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              href={settings.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="hero-primary"
              size="pill"
            >
              <MessageCircle className="size-4" />
              Message on Facebook
            </Button>
            <Button href="/contact" variant="hero-secondary" size="pill">
              Contact Us
            </Button>
          </div>
        </div>
      </div>

      {/* Main 4-column footer */}
      <div className="page-container pt-14 pb-10 md:pt-18">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="col-span-2 lg:col-span-1">
            <Link href="/" aria-label="DEKOY Home" className="inline-flex">
              <Logo tone="light" variant="lockup" className="h-11 w-auto" />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-ivory/75">
              {SITE_CONFIG.tagline} Crafted in {SITE_CONFIG.location}.
            </p>
            <div className="mt-6 flex items-center gap-2.5">
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="DEKOY Facebook"
                className="flex size-10 items-center justify-center rounded-full border border-ivory/20 text-ivory transition-colors hover:bg-ivory hover:text-forest"
              >
                <MessageCircle className="size-4" />
              </a>
              <a
                href={`mailto:${settings.supportEmail}`}
                aria-label={settings.supportEmail}
                className="flex size-10 items-center justify-center rounded-full border border-ivory/20 text-ivory transition-colors hover:bg-ivory hover:text-forest"
              >
                <Mail className="size-4" />
              </a>
              <a
                href={`tel:${settings.supportPhone.replace(/[^+\d]/g, "")}`}
                aria-label={settings.supportPhone}
                className="flex size-10 items-center justify-center rounded-full border border-ivory/20 text-ivory transition-colors hover:bg-ivory hover:text-forest"
              >
                <Phone className="size-4" />
              </a>
            </div>
          </div>

          <div>
            <h3 className={colTitle}>Shop</h3>
            <ul className="mt-3">
              <li>
                <Link href="/shop" className={colLink}>
                  All Products
                </Link>
              </li>
              <li>
                <Link href="/collections/new-arrivals" className={colLink}>
                  New Arrivals
                </Link>
              </li>
              <li>
                <Link href="/collections/best-sellers" className={colLink}>
                  Best Sellers
                </Link>
              </li>
              {categories.slice(0, 4).map((cat) => (
                <li key={cat.id}>
                  <Link href={`/collections/${cat.slug}`} className={colLink}>
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className={colTitle}>Brand</h3>
            <ul className="mt-3">
              <li>
                <Link href="/about" className={colLink}>
                  About DEKOY
                </Link>
              </li>
              <li>
                <Link href="/faq" className={colLink}>
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/track" className={colLink}>
                  Track Order
                </Link>
              </li>
              <li>
                <Link href="/shipping-returns" className={colLink}>
                  Shipping & Returns
                </Link>
              </li>
              <li>
                <Link href="/contact" className={colLink}>
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/search" className={colLink}>
                  Search
                </Link>
              </li>
            </ul>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <h3 className={colTitle}>Connect</h3>
            <ul className="mt-3">
              <li>
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${colLink} gap-1.5`}
                >
                  Facebook Page
                  <ArrowUpRight className="size-3.5" />
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className={`${colLink} break-all`}
                >
                  {settings.supportEmail}
                </a>
              </li>
              <li>
                <a
                  href={`tel:${settings.supportPhone.replace(/[^+\d]/g, "")}`}
                  className={`${colLink} gap-1.5`}
                >
                  <Phone className="size-3.5" />
                  {settings.supportPhone}
                </a>
              </li>
              <li className="pt-2 text-xs text-ivory/60">
                {SITE_CONFIG.location}
              </li>
            </ul>
          </div>
        </div>

        {/* Subtle decorative brand watermark (SVG avoids false Axe text-contrast flags) */}
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 960 140"
          className="mt-14 block h-auto w-full max-w-5xl mx-auto select-none pointer-events-none"
        >
          <text
            x="50%"
            y="112"
            textAnchor="middle"
            fill="#F8F7F2"
            fillOpacity="0.06"
            fontFamily="var(--font-display), Manrope, system-ui, sans-serif"
            fontWeight="700"
            fontSize="124"
            letterSpacing="28"
          >
            DEKOY
          </text>
        </svg>

        <div className="mt-8 flex flex-col-reverse items-center justify-between gap-4 border-t border-ivory/15 pt-6 text-xs text-ivory/70 sm:flex-row">
          <p>© {new Date().getFullYear()} DEKOY. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link
              href="/privacy"
              className="inline-flex min-h-10 items-center transition-colors hover:text-ivory"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-10 items-center transition-colors hover:text-ivory"
            >
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
