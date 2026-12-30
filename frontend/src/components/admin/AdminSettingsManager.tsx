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
} from "@/types/storefront";

export function AdminSettingsManager({
  initialSettings,
}: {
  initialSettings: SiteSettingsDTO;
}) {
  const router = useRouter();
  const [storeName, setStoreName] = useState(initialSettings.storeName ?? "DEKOY");
  const [currencyCode, setCurrencyCode] = useState(initialSettings.currencyCode ?? "BDT");
  const [currencySymbol, setCurrencySymbol] = useState(initialSettings.currencySymbol ?? "৳");
  const [timezone, setTimezone] = useState(initialSettings.timezone ?? "Asia/Dhaka");
  const [supportPhone, setSupportPhone] = useState(initialSettings.supportPhone ?? "01799-093453");
  const [supportEmail, setSupportEmail] = useState(
    initialSettings.supportEmail ?? "dekoybd@gmail.com"
  );
  const [facebookUrl, setFacebookUrl] = useState(
    initialSettings.facebookUrl ?? "https://www.facebook.com/DekoyBD"
  );
  const [supportEnabled, setSupportEnabled] = useState(initialSettings.supportEnabled ?? true);
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(initialSettings.lowStockThreshold ?? 5)
  );
  const [freeDeliveryBdt, setFreeDeliveryBdt] = useState(
    String(Math.round((initialSettings.freeDeliveryThresholdMinor ?? 0) / 100))
  );
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZoneDTO[]>(
    initialSettings.deliveryZones && initialSettings.deliveryZones.length > 0
      ? initialSettings.deliveryZones
      : [
          { name: "Inside Dhaka", feeMinor: 8000, estimatedDays: "1-2 days", isActive: true },
          { name: "Outside Dhaka", feeMinor: 15000, estimatedDays: "3-5 days", isActive: true },
        ]
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfigDTO[]>(
    initialSettings.paymentMethods && initialSettings.paymentMethods.length > 0
      ? initialSettings.paymentMethods
      : [
          {
            code: "cod",
            label: "Cash on Delivery (COD)",
            description: "Pay upon delivery",
            isActive: true,
          },
        ]
  );
  const [invoiceBusinessName, setInvoiceBusinessName] = useState(
    initialSettings.invoiceConfig?.businessName ?? "DEKOY"
  );
  const [invoiceAddress, setInvoiceAddress] = useState(
    initialSettings.invoiceConfig?.address ?? "Dhaka, Bangladesh"
  );
  const [invoiceFooter, setInvoiceFooter] = useState(
    initialSettings.invoiceConfig?.footerNote ?? "Thank you for choosing DEKOY."
  );
  const [returnPolicy, setReturnPolicy] = useState(
    initialSettings.returnPolicy ??
      "7-day easy size exchange on unworn items with original tags."
  );
  const [cancellationPolicy, setCancellationPolicy] = useState(
    initialSettings.cancellationPolicy ?? "Orders may be cancelled prior to dispatch."
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        storeName: storeName.trim(),
        currencyCode: currencyCode.trim().toUpperCase(),
        currencySymbol: currencySymbol.trim(),
        timezone: timezone.trim(),
        supportPhone: supportPhone.trim(),
        supportEmail: supportEmail.trim(),
        facebookUrl: facebookUrl.trim(),
        supportEnabled,
        lowStockThreshold: Math.max(0, Math.floor(Number(lowStockThreshold) || 5)),
        freeDeliveryThresholdMinor: Math.max(
          0,
          Math.round((Number(freeDeliveryBdt) || 0) * 100)
        ),
        deliveryZones,
        paymentMethods,
        invoiceConfig: {
          businessName: invoiceBusinessName.trim(),
          address: invoiceAddress.trim(),
          footerNote: invoiceFooter.trim(),
        },
        returnPolicy: returnPolicy.trim(),
        cancellationPolicy: cancellationPolicy.trim(),
      };

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        toast.error("Failed to save store settings");
        return;
      }
      toast.success("Store settings updated");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <div>
        <p className="eyebrow eyebrow-tick mb-1.5">Business Configuration</p>
        <h1 className="section-heading text-3xl">Store Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Configure currency, timezone, delivery zones, payment methods, invoices, and store
          policies.
        </p>
      </div>

      {/* Store Info & Regional */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-base font-semibold text-charcoal">
          Store Identity, Currency & Timezone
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
            <Input
              id="st-cur"
              required
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-sym">Currency Symbol</Label>
            <Input
              id="st-sym"
              required
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-tz">Business Timezone</Label>
            <select
              id="st-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
            >
              <option value="Asia/Dhaka">Asia/Dhaka (UTC+06:00)</option>
              <option value="UTC">UTC</option>
            </select>
          </div>
        </div>
      </section>

      {/* Delivery Zones & Thresholds */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Delivery Zones & Stock Threshold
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
                { name: "New Zone", feeMinor: 12000, estimatedDays: "2-4 days", isActive: true },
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
              className="grid grid-cols-1 gap-2 rounded-xl border border-line bg-ivory p-3 sm:grid-cols-12 items-center"
            >
              <Input
                className="sm:col-span-4"
                value={zone.name}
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
                  disabled={deliveryZones.length <= 1}
                  onClick={() => setDeliveryZones(deliveryZones.filter((_, i) => i !== idx))}
                  className="text-destructive"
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
        <div className="space-y-2.5">
          {paymentMethods.map((pm, idx) => (
            <div
              key={pm.code}
              className="flex items-center justify-between rounded-xl border border-line bg-ivory px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-charcoal">{pm.label}</p>
                <p className="text-xs text-ink-muted">{pm.description}</p>
              </div>
              <Switch
                checked={pm.isActive}
                onCheckedChange={(isActive) =>
                  setPaymentMethods(
                    paymentMethods.map((m, i) => (i === idx ? { ...m, isActive } : m))
                  )
                }
              />
            </div>
          ))}
        </div>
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
              required
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-email">Support Email</Label>
            <Input
              id="sup-email"
              type="email"
              required
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sup-fb">Facebook URL</Label>
            <Input
              id="sup-fb"
              type="url"
              required
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Invoice & Policies */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-base font-semibold text-charcoal">Invoice & Store Policies</h2>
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
            <Label htmlFor="pol-ret">Return & Exchange Policy</Label>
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
