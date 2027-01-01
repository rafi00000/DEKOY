"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type {
  DeliveryZoneDTO,
  PaymentMethodConfigDTO,
  SiteSettingsDTO,
  SizeGuideDTO,
} from "@/types/storefront";

const DEFAULT_COD_METHOD: PaymentMethodConfigDTO = {
  code: "cod",
  label: "Cash on Delivery (COD)",
  description: "Pay upon delivery",
  isActive: true,
};

export function AdminSettingsManager({
  initialSettings,
}: {
  initialSettings: SiteSettingsDTO;
}) {
  const router = useRouter();
  const [storeName, setStoreName] = useState(initialSettings.storeName ?? "DEKOY");
  const [currencySymbol, setCurrencySymbol] = useState(initialSettings.currencySymbol ?? "৳");
  const [supportPhone, setSupportPhone] = useState(initialSettings.supportPhone ?? "");
  const [supportEmail, setSupportEmail] = useState(initialSettings.supportEmail ?? "");
  const [facebookUrl, setFacebookUrl] = useState(initialSettings.facebookUrl ?? "");
  const [supportEnabled, setSupportEnabled] = useState(initialSettings.supportEnabled ?? true);
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(initialSettings.lowStockThreshold ?? 5)
  );
  const [freeDeliveryBdt, setFreeDeliveryBdt] = useState(
    String(Math.round((initialSettings.freeDeliveryThresholdMinor ?? 0) / 100))
  );
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZoneDTO[]>(
    initialSettings.deliveryZones ?? []
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfigDTO[]>(
    initialSettings.paymentMethods && initialSettings.paymentMethods.length > 0
      ? initialSettings.paymentMethods
      : [DEFAULT_COD_METHOD]
  );
  const [invoiceBusinessName, setInvoiceBusinessName] = useState(
    initialSettings.invoiceConfig?.businessName ?? initialSettings.storeName ?? "DEKOY"
  );
  const [invoiceAddress, setInvoiceAddress] = useState(
    initialSettings.invoiceConfig?.address ?? ""
  );
  const [invoiceFooter, setInvoiceFooter] = useState(
    initialSettings.invoiceConfig?.footerNote ?? ""
  );
  const [returnPolicy, setReturnPolicy] = useState(initialSettings.returnPolicy ?? "");
  const [cancellationPolicy, setCancellationPolicy] = useState(
    initialSettings.cancellationPolicy ?? ""
  );
  const [sizeGuides, setSizeGuides] = useState<SizeGuideDTO[]>(
    initialSettings.sizeGuides ?? []
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const normalizedSizeGuides = sizeGuides
        .map((g) => {
          const columns = g.columns.map((c) => c.trim()).filter(Boolean);
          const colCount = Math.max(2, columns.length);
          const rows = g.rows
            .map((r) => {
              const cells = Array.from({ length: colCount }, (_, i) => (r[i] ?? "").trim());
              return cells;
            })
            .filter((r) => r.some(Boolean));
          return {
            key: g.key
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9-]+/g, "-")
              .replace(/^-|-$/g, ""),
            title: g.title.trim(),
            note: (g.note ?? "").trim(),
            columns,
            rows,
          };
        })
        .filter((g) => g.key && g.title && g.columns.length >= 2 && g.rows.length >= 1);

      const payload = {
        storeName: storeName.trim(),
        currencyCode: "BDT" as const,
        currencySymbol: currencySymbol.trim() || "৳",
        timezone: "Asia/Dhaka" as const,
        supportPhone: supportPhone.trim(),
        supportEmail: supportEmail.trim(),
        facebookUrl: facebookUrl.trim(),
        supportEnabled,
        lowStockThreshold: Math.max(0, Math.floor(Number(lowStockThreshold) || 0)),
        freeDeliveryThresholdMinor: Math.max(
          0,
          Math.round((Number(freeDeliveryBdt) || 0) * 100)
        ),
        deliveryZones: deliveryZones.map((z) => ({
          name: z.name.trim(),
          feeMinor: Math.max(0, Math.round(z.feeMinor || 0)),
          estimatedDays: (z.estimatedDays ?? "").trim(),
          isActive: Boolean(z.isActive),
        })),
        paymentMethods: paymentMethods.map((pm) => ({
          code: "cod" as const,
          label: pm.label.trim() || "Cash on Delivery",
          description: (pm.description ?? "").trim(),
          isActive: Boolean(pm.isActive),
        })),
        invoiceConfig: {
          businessName: invoiceBusinessName.trim() || storeName.trim() || "DEKOY",
          address: invoiceAddress.trim(),
          footerNote: invoiceFooter.trim(),
        },
        returnPolicy: returnPolicy.trim(),
        cancellationPolicy: cancellationPolicy.trim(),
        sizeGuides: normalizedSizeGuides,
      };

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        toast.error(err?.message || "Failed to save store settings");
        return;
      }
      setSizeGuides(normalizedSizeGuides);
      toast.success("Store settings updated — storefront revalidated");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const addSizeGuide = () => {
    const nextIdx = sizeGuides.length + 1;
    setSizeGuides([
      ...sizeGuides,
      {
        key: `guide-${nextIdx}`,
        title: "New Size Guide (Inches)",
        note: "Garment measurements in inches.",
        columns: ["Size", "Chest", "Length"],
        rows: [
          ["S", "38", "27"],
          ["M", "40", "28"],
          ["L", "42", "29"],
        ],
      },
    ]);
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <div>
        <p className="eyebrow eyebrow-tick mb-1.5">Business Configuration</p>
        <h1 className="section-heading text-3xl">Store Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Configure store identity, delivery zones, payment methods, size guides, invoices, and
          policies.
        </p>
      </div>

      {/* Store Info & Regional */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-base font-semibold text-charcoal">
          Store Identity, Currency &amp; Timezone
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="st-name">Store Name</Label>
            <Input
              id="st-name"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-cur">Currency Code</Label>
            <Input id="st-cur" value="BDT" readOnly className="bg-ivory text-ink-muted" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-sym">Currency Symbol</Label>
            <Input
              id="st-sym"
              required
              maxLength={10}
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-tz">Business Timezone</Label>
            <Input
              id="st-tz"
              value="Asia/Dhaka (UTC+06:00)"
              readOnly
              className="bg-ivory text-ink-muted"
            />
          </div>
        </div>
      </section>

      {/* Delivery Zones & Thresholds */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Delivery Zones &amp; Stock Threshold
            </h2>
            <p className="text-xs text-ink-muted">
              Standard delivery rates and global low-stock alert baseline.
            </p>
          </div>
          <Button
            type="button"
            variant="brand-outline"
            size="pill-sm"
            onClick={() =>
              setDeliveryZones([
                ...deliveryZones,
                { name: `Zone ${deliveryZones.length + 1}`, feeMinor: 12000, estimatedDays: "2-4 days", isActive: true },
              ])
            }
          >
            <Plus className="size-3.5" />
            Add Zone
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="st-free">Free Delivery Threshold (BDT ৳, 0 = disabled)</Label>
            <Input
              id="st-free"
              type="number"
              min={0}
              value={freeDeliveryBdt}
              onChange={(e) => setFreeDeliveryBdt(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-low">Default Low-Stock Alert Threshold (Units)</Label>
            <Input
              id="st-low"
              type="number"
              min={0}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {deliveryZones.map((zone, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 items-center gap-2 rounded-xl border border-line bg-ivory p-3 sm:grid-cols-12"
            >
              <Input
                className="sm:col-span-4"
                value={zone.name}
                required
                placeholder="Zone name"
                onChange={(e) =>
                  setDeliveryZones(
                    deliveryZones.map((z, i) => (i === idx ? { ...z, name: e.target.value } : z))
                  )
                }
              />
              <Input
                className="sm:col-span-3"
                type="number"
                min={0}
                value={Math.round((zone.feeMinor || 0) / 100)}
                placeholder="Charge (৳)"
                onChange={(e) =>
                  setDeliveryZones(
                    deliveryZones.map((z, i) =>
                      i === idx
                        ? { ...z, feeMinor: Math.max(0, Math.round(Number(e.target.value) * 100)) }
                        : z
                    )
                  )
                }
              />
              <Input
                className="sm:col-span-3"
                value={zone.estimatedDays}
                placeholder="1-2 days"
                onChange={(e) =>
                  setDeliveryZones(
                    deliveryZones.map((z, i) =>
                      i === idx ? { ...z, estimatedDays: e.target.value } : z
                    )
                  )
                }
              />
              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                <Switch
                  checked={zone.isActive}
                  onCheckedChange={(isActive) =>
                    setDeliveryZones(
                      deliveryZones.map((z, i) => (i === idx ? { ...z, isActive } : z))
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDeliveryZones(deliveryZones.filter((_, i) => i !== idx))}
                  className="text-destructive"
                  aria-label={`Remove ${zone.name}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Payment Methods */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-base font-semibold text-charcoal">Available Payment Methods</h2>
        <div className="space-y-3">
          {paymentMethods.map((pm, idx) => (
            <div
              key={pm.code}
              className="grid gap-3 rounded-xl border border-line bg-ivory p-4 sm:grid-cols-12 sm:items-center"
            >
              <div className="space-y-1 sm:col-span-4">
                <Label className="text-xs">Display Label</Label>
                <Input
                  required
                  maxLength={100}
                  value={pm.label}
                  onChange={(e) =>
                    setPaymentMethods(
                      paymentMethods.map((m, i) =>
                        i === idx ? { ...m, label: e.target.value } : m
                      )
                    )
                  }
                />
              </div>
              <div className="space-y-1 sm:col-span-6">
                <Label className="text-xs">Checkout Description</Label>
                <Input
                  maxLength={300}
                  value={pm.description}
                  onChange={(e) =>
                    setPaymentMethods(
                      paymentMethods.map((m, i) =>
                        i === idx ? { ...m, description: e.target.value } : m
                      )
                    )
                  }
                />
              </div>
              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                <span className="text-xs text-ink-muted">Active</span>
                <Switch
                  checked={pm.isActive}
                  onCheckedChange={(isActive) =>
                    setPaymentMethods(
                      paymentMethods.map((m, i) => (i === idx ? { ...m, isActive } : m))
                    )
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Size Guides */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-charcoal">Product Size Guides</h2>
            <p className="text-xs text-ink-muted">
              Create measurement charts assignable to products in the Product Editor.
            </p>
          </div>
          <Button type="button" variant="brand-outline" size="pill-sm" onClick={addSizeGuide}>
            <Plus className="size-3.5" />
            Add Size Guide
          </Button>
        </div>

        {sizeGuides.length === 0 ? (
          <p className="text-xs text-ink-muted">
            No size guides configured. Add a chart above to show size guides on product pages.
          </p>
        ) : (
          <div className="space-y-4">
            {sizeGuides.map((guide, gIdx) => (
              <div
                key={`${guide.key}-${gIdx}`}
                className="space-y-3 rounded-xl border border-line bg-ivory p-4"
              >
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="space-y-1 sm:col-span-3">
                    <Label className="text-xs">Key (slug)</Label>
                    <Input
                      required
                      maxLength={40}
                      placeholder="tops"
                      value={guide.key}
                      onChange={(e) =>
                        setSizeGuides(
                          sizeGuides.map((g, i) =>
                            i === gIdx ? { ...g, key: e.target.value } : g
                          )
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-7">
                    <Label className="text-xs">Chart Title</Label>
                    <Input
                      required
                      maxLength={120}
                      value={guide.title}
                      onChange={(e) =>
                        setSizeGuides(
                          sizeGuides.map((g, i) =>
                            i === gIdx ? { ...g, title: e.target.value } : g
                          )
                        )
                      }
                    />
                  </div>
                  <div className="flex items-end justify-end sm:col-span-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive"
                      aria-label={`Delete ${guide.title}`}
                      onClick={() =>
                        setSizeGuides(sizeGuides.filter((_, i) => i !== gIdx))
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Fit Note (Optional)</Label>
                    <Input
                      maxLength={300}
                      value={guide.note ?? ""}
                      onChange={(e) =>
                        setSizeGuides(
                          sizeGuides.map((g, i) =>
                            i === gIdx ? { ...g, note: e.target.value } : g
                          )
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Columns (comma-separated, min 2)</Label>
                    <Input
                      required
                      value={guide.columns.join(", ")}
                      onChange={(e) => {
                        const cols = e.target.value.split(",").map((c) => c.trimStart());
                        setSizeGuides(
                          sizeGuides.map((g, i) =>
                            i === gIdx ? { ...g, columns: cols } : g
                          )
                        );
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    Rows (one row per line, comma-separated matching columns)
                  </Label>
                  <Textarea
                    rows={4}
                    value={guide.rows.map((r) => r.join(", ")).join("\n")}
                    onChange={(e) => {
                      const rows = e.target.value
                        .split("\n")
                        .map((line) => line.split(",").map((cell) => cell.trim()));
                      setSizeGuides(
                        sizeGuides.map((g, i) => (i === gIdx ? { ...g, rows } : g))
                      );
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Customer Support */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-charcoal">Customer Support</h2>
          <Switch checked={supportEnabled} onCheckedChange={setSupportEnabled} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="sup-phone">Support Phone</Label>
            <Input
              id="sup-phone"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-email">Support Email</Label>
            <Input
              id="sup-email"
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-fb">Facebook URL</Label>
            <Input
              id="sup-fb"
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Invoice & Policies */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-base font-semibold text-charcoal">Invoice &amp; Store Policies</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="inv-biz">Invoice Business Name</Label>
            <Input
              id="inv-biz"
              value={invoiceBusinessName}
              onChange={(e) => setInvoiceBusinessName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-addr">Invoice Address</Label>
            <Input
              id="inv-addr"
              value={invoiceAddress}
              onChange={(e) => setInvoiceAddress(e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inv-foot">Invoice Footer Note</Label>
          <Input
            id="inv-foot"
            value={invoiceFooter}
            onChange={(e) => setInvoiceFooter(e.target.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pol-ret">Return &amp; Exchange Policy</Label>
            <Textarea
              id="pol-ret"
              rows={3}
              value={returnPolicy}
              onChange={(e) => setReturnPolicy(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-can">Cancellation Policy</Label>
            <Textarea
              id="pol-can"
              rows={3}
              value={cancellationPolicy}
              onChange={(e) => setCancellationPolicy(e.target.value)}
            />
          </div>
        </div>
      </section>

      <Button type="submit" disabled={saving} variant="brand" size="pill">
        <Save className="size-4" />
        {saving ? "Saving Settings..." : "Save Store Settings"}
      </Button>
    </form>
  );
}
