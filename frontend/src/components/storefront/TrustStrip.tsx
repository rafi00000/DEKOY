import { Banknote, MessageCircle, RefreshCw, Truck } from "lucide-react";
import type { SiteSettingsDTO } from "@/types/storefront";

export function TrustStrip({ settings }: { settings: SiteSettingsDTO }) {
  const payment = settings.paymentMethods?.find(method => method.isActive && method.code === "cod");
  const zones = settings.deliveryZones?.filter(zone => zone.isActive !== false) ?? [];
  const pillars = [
    zones.length ? { icon:Truck,title:"Delivery areas",body:zones.map(zone=>zone.name).join(", ") } : null,
    payment ? { icon:Banknote,title:payment.label,body:payment.description } : null,
    settings.returnPolicy ? { icon:RefreshCw,title:"Returns and exchanges",body:settings.returnPolicy } : null,
    settings.supportEnabled && (settings.supportPhone || settings.supportEmail) ? { icon:MessageCircle,title:"Customer support",body:settings.supportPhone || settings.supportEmail } : null,
  ].filter(item => item !== null);
  if (!pillars.length) return null;
  return <section aria-label="Store information" className="section-y pt-4"><div className="page-container">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {pillars.map(({icon:Icon,title,body})=><div key={title} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-subtle)]">
        <div className="flex size-10 items-center justify-center rounded-full bg-sage/70 text-forest"><Icon className="size-4.5" strokeWidth={1.75}/></div>
        <h3 className="text-sm font-semibold text-charcoal">{title}</h3><p className="break-words text-xs leading-relaxed text-ink-muted">{body}</p>
      </div>)}
    </div>
  </div></section>;
}
