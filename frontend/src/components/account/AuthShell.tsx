import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/Logo";

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="page-container py-10 md:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[20px] border border-line bg-surface shadow-[var(--shadow-subtle)] lg:grid-cols-12">
        {/* Left: Calm Human-Free Editorial Studio Panel (Desktop) */}
        <div className="relative hidden min-h-[540px] flex-col justify-between overflow-hidden bg-forest p-10 text-ivory lg:col-span-5 lg:flex">
          <Image
            src="/images/editorial-brand-story.webp"
            alt="DEKOY folded organic cotton and brushed twill garments on a studio console"
            fill
            sizes="42vw"
            className="object-cover opacity-35"
            priority
          />
          <div className="relative z-10">
            <Link href="/" aria-label="DEKOY Home">
              <Logo variant="lockup" className="h-9" />
            </Link>
          </div>
          <div className="relative z-10 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-sage">
              DEKOY Account
            </p>
            <p className="text-2xl font-bold leading-snug tracking-tight text-ivory">
              Faster checkout, live order tracking, and saved essentials in one place.
            </p>
            <p className="text-xs leading-relaxed text-ivory/75">
              Cash on Delivery across Bangladesh · Saved delivery addresses · Instant invoice access
            </p>
          </div>
        </div>

        {/* Right: Clean Minimal Form */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7 lg:p-12">
          <div className="mb-7">
            <p className="eyebrow eyebrow-tick mb-2">{eyebrow}</p>
            <h1 className="section-heading text-2xl sm:text-3xl">{title}</h1>
            <p className="mt-1.5 text-sm text-ink-muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
