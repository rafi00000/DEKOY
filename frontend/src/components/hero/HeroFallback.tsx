import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HeroSettingsDTO } from "@/types/storefront";

export function HeroFallback({
  settings,
  storeName = "DEKOY",
  location,
}: {
  settings: HeroSettingsDTO;
  storeName?: string;
  location?: string;
}) {
  const eyebrow = location ? `${storeName} — ${location}` : storeName;
  const heading = settings.fallbackHeading?.trim() || storeName;
  const subtitle = settings.fallbackSubtitle?.trim();

  return (
    <section
      aria-label={`${storeName} Featured`}
      className="on-forest relative flex aspect-[4/5] max-h-[70svh] min-h-[26rem] w-full items-end overflow-hidden md:aspect-auto md:h-[calc(100svh-4.5rem)] md:max-h-[58rem] md:min-h-[34rem]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_25%,rgba(220,231,221,0.16),transparent_55%)]"
      />
      <div className="page-container relative z-10 pb-10 sm:pb-16 lg:pb-20">
        <p className="eyebrow mb-3 text-ivory/80">{eyebrow}</p>
        <h1 className="section-heading max-w-3xl whitespace-pre-line text-4xl text-ivory sm:text-5xl lg:text-6xl">
          {heading}
        </h1>
        {subtitle && (
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-ivory/80 sm:text-base">
            {subtitle}
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Button
            href={settings.fallbackCtaUrl || "/shop"}
            variant="hero-primary"
            size="pill-lg"
          >
            {settings.fallbackCtaLabel || "Shop Collection"}
            <ArrowRight className="size-4" />
          </Button>
          <Button href="/collections" variant="hero-secondary" size="pill-lg">
            Explore Collections
          </Button>
        </div>
      </div>
    </section>
  );
}
