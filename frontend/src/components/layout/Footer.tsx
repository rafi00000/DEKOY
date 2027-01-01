import Link from "next/link";
import { ArrowUpRight, Globe, Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/Logo";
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
  const content = settings.storefrontContent;
  const brandName = settings.storeName?.trim() || "DEKOY";
  const tagline = content?.tagline?.trim();
  const footerLinks =
    Array.isArray(content?.footerLinks) && content.footerLinks.length > 0
      ? content.footerLinks
      : [
          { label: "About", href: "/about" },
          { label: "FAQ", href: "/faq" },
          { label: "Track Order", href: "/track" },
          { label: "Shipping & Returns", href: "/shipping-returns" },
          { label: "Contact", href: "/contact" },
          { label: "Search", href: "/search" },
        ];
  return (
    <footer className="on-forest mt-auto overflow-hidden">
      {/* Support conversion card */}
      {settings.supportEnabled && <div className="page-container pt-14 md:pt-20">
        <div className="flex flex-col gap-6 rounded-3xl bg-forest-elevated p-7 sm:p-10 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="eyebrow mb-2 text-ivory/75">Direct Support</p>
            <h2 className="section-heading text-2xl text-ivory sm:text-3xl md:text-4xl">
              Need help with sizing or an order?
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-ivory/80 md:text-base">
              Get help with product details, sizing, and orders.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {settings.facebookUrl && <Button
              href={settings.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="hero-primary"
              size="pill"
            >
              <MessageCircle className="size-4" />
              Message on Facebook
            </Button>}
            <Button href="/contact" variant="hero-secondary" size="pill">
              Contact Us
            </Button>
          </div>
        </div>
      </div>

      }

      {/* Main 4-column footer */}
      <div className="page-container pt-14 pb-10 md:pt-18">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="col-span-2 lg:col-span-1">
            <Link href="/" aria-label={`${brandName} Home`} className="inline-flex">
              <Logo tone="light" variant="lockup" className="h-11 w-auto" />
            </Link>
            {tagline && (
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-ivory/75">
                {tagline}
              </p>
            )}
            <div className="mt-6 flex items-center gap-2.5">
              {settings.facebookUrl && <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${brandName} Facebook`}
                className="flex size-10 items-center justify-center rounded-full border border-ivory/20 text-ivory transition-colors hover:bg-ivory hover:text-forest"
              >
                <MessageCircle className="size-4" />
              </a>}
              {settings.instagramUrl && <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${brandName} Instagram`}
                className="flex size-10 items-center justify-center rounded-full border border-ivory/20 text-ivory transition-colors hover:bg-ivory hover:text-forest"
              >
                <Globe className="size-4" />
              </a>}
              {settings.supportEmail && <a
                href={`mailto:${settings.supportEmail}`}
                aria-label={settings.supportEmail}
                className="flex size-10 items-center justify-center rounded-full border border-ivory/20 text-ivory transition-colors hover:bg-ivory hover:text-forest"
              >
                <Mail className="size-4" />
              </a>}
              {settings.supportPhone && <a
                href={`tel:${settings.supportPhone.replace(/[^+\d]/g, "")}`}
                aria-label={settings.supportPhone}
                className="flex size-10 items-center justify-center rounded-full border border-ivory/20 text-ivory transition-colors hover:bg-ivory hover:text-forest"
              >
                <Phone className="size-4" />
              </a>}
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
              {footerLinks.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={colLink}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <h3 className={colTitle}>Connect</h3>
            <ul className="mt-3">
              {settings.facebookUrl && <li><a className={colLink} href={settings.facebookUrl} target="_blank" rel="noopener noreferrer">Facebook <ArrowUpRight className="ml-1 size-3.5" /></a></li>}
              {settings.instagramUrl && <li><a className={colLink} href={settings.instagramUrl} target="_blank" rel="noopener noreferrer">Instagram <ArrowUpRight className="ml-1 size-3.5" /></a></li>}
              {settings.supportEmail && <li><a className={`${colLink} break-all`} href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a></li>}
              {settings.supportPhone && <li><a className={colLink} href={`tel:${settings.supportPhone.replace(/[^+\d]/g, "")}`}>{settings.supportPhone}</a></li>}
              {(content?.location || settings.invoiceConfig?.address) && <li className="pt-2 text-xs text-ivory/60">{content?.location || settings.invoiceConfig?.address}</li>}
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
            {brandName.toUpperCase()}
          </text>
        </svg>

        <div className="mt-8 flex flex-col-reverse items-center justify-between gap-4 border-t border-ivory/15 pt-6 text-xs text-ivory/70 sm:flex-row">
          <p>© {new Date().getFullYear()} {brandName}. All rights reserved.</p>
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
