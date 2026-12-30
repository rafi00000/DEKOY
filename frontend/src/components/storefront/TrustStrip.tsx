import { Banknote, Leaf, MessageCircle, RefreshCw } from "lucide-react";

const PILLARS = [
  {
    icon: Leaf,
    title: "Breathable Fabrics",
    body: "Combed cottons, linen blends, and structured piqué selected for all-day comfort.",
  },
  {
    icon: Banknote,
    title: "Cash on Delivery",
    body: "Simple, seamless checkout with Cash on Delivery across Bangladesh.",
  },
  {
    icon: RefreshCw,
    title: "Easy Exchanges",
    body: "Hassle-free size exchanges within 7 days on unworn pieces.",
  },
  {
    icon: MessageCircle,
    title: "Direct Studio Support",
    body: "Real assistance via Facebook and phone from our Dhaka team.",
  },
];

export function TrustStrip() {
  return (
    <section aria-label="Store commitments" className="section-y pt-4">
      <div className="page-container">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-subtle)]"
              >
                <div className="flex size-10 items-center justify-center rounded-full bg-sage/70 text-forest">
                  <Icon className="size-4.5" strokeWidth={1.75} />
                </div>
                <h3 className="text-sm font-semibold text-charcoal">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
