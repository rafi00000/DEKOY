"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageCircle,
  PackageSearch,
  Phone,
  RefreshCw,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/money";
import type { OrderReceiptDTO } from "@/services/commerce/types";

const TIMELINE_STEPS = [
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
] as const;

const STEP_INDEX: Record<string, number> = {
  pending: 0,
  confirmed: 1,
  packed: 2,
  processing: 2,
  shipped: 3,
  out_for_delivery: 3,
  delivered: 4,
  partially_returned: 4,
  returned: 4,
};

function friendlyPaymentLabel(status: string): string {
  if (status === "paid") return "Paid";
  if (status === "partially_paid") return "Partially Paid";
  if (status === "refunded") return "Refunded";
  if (status === "partially_refunded") return "Partially Refunded";
  return "Cash on Delivery (Unpaid)";
}

export function TrackOrderClient({
  storeName = "DEKOY",
  supportEnabled = true,
  supportPhone = "",
  facebookUrl = "",
}: {
  storeName?: string;
  supportEnabled?: boolean;
  supportPhone?: string;
  facebookUrl?: string;
} = {}) {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";
  const initialOrderNum = searchParams.get("orderNumber") ?? "";

  const [orderNumberInput, setOrderNumberInput] = useState(initialOrderNum);
  const [phoneInput, setPhoneInput] = useState("");
  const [activeQuery, setActiveQuery] = useState<string>(() =>
    initialToken ? `token=${encodeURIComponent(initialToken)}` : ""
  );
  const [order, setOrder] = useState<OrderReceiptDTO | null>(null);
  const [loading, setLoading] = useState(Boolean(initialToken));
  const [error, setError] = useState("");
  const [pollTick, setPollTick] = useState(0);

  // Fetch order when query or pollTick changes
  useEffect(() => {
    if (!activeQuery) return;
    let cancelled = false;

    fetch(`/api/track?${activeQuery}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!cancelled) {
          if (!res.ok) {
            setError(json.message || "Could not find a matching order.");
            setOrder(null);
          } else {
            setError("");
            setOrder(json);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setError("Network error while checking order status.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeQuery, pollTick]);

  // Visibility-aware lightweight polling every 25s (pauses automatically when tab is hidden)
  useEffect(() => {
    if (!activeQuery) return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        setPollTick((t) => t + 1);
      }
    }, 25000);
    return () => clearInterval(interval);
  }, [activeQuery]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const num = orderNumberInput.trim().toUpperCase();
    const phone = phoneInput.trim();
    if (!num || !phone) {
      setError("Please enter both your Order ID and Mobile Number.");
      return;
    }
    setLoading(true);
    setError("");
    setActiveQuery(
      `orderNumber=${encodeURIComponent(num)}&phone=${encodeURIComponent(phone)}`
    );
  };

  const currentStepIdx = order ? (STEP_INDEX[order.status] ?? -1) : -1;
  const isException =
    order &&
    ["cancelled", "delivery_failed", "returning_to_origin", "returned_to_origin"].includes(
      order.status
    );

  return (
    <div className="page-container py-10 md:py-14">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="text-center">
          <p className="eyebrow eyebrow-tick mb-2 inline-block">Order Status</p>
          <h1 className="section-heading text-3xl sm:text-4xl">Track Your Order</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Enter your Order ID and mobile number to see live delivery progress.
          </p>
        </div>

        {/* Lookup Form */}
        <form
          onSubmit={handleLookup}
          className="grid gap-3 rounded-[16px] border border-line bg-surface p-5 shadow-[var(--shadow-subtle)] sm:grid-cols-12 sm:items-end"
        >
          <div className="space-y-1.5 sm:col-span-5">
            <Label htmlFor="track-order-id">Order ID *</Label>
            <Input
              id="track-order-id"
              required
              value={orderNumberInput}
              onChange={(e) => setOrderNumberInput(e.target.value.toUpperCase())}
              placeholder="e.g. DK-10001"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-4">
            <Label htmlFor="track-phone">Mobile Number *</Label>
            <Input
              id="track-phone"
              type="tel"
              required
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="017XX-XXXXXX"
            />
          </div>
          <div className="sm:col-span-3">
            <Button
              type="submit"
              loading={loading}
              variant="brand"
              size="pill"
              className="w-full"
            >
              <PackageSearch className="size-4" />
              Track
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-xs font-medium text-destructive sm:col-span-12">
              {error}
            </p>
          )}
        </form>

        {/* Live Tracking Result */}
        {order && (
          <div className="space-y-6 rounded-[20px] border border-line bg-surface p-6 shadow-[var(--shadow-subtle)] sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="section-heading text-2xl">{order.orderNumber}</h2>
                  <Badge variant={isException ? "destructive" : "default"}>
                    {order.status.replace(/_/g, " ")}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  Placed on{" "}
                  {new Date(order.createdAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="pill-sm"
                onClick={() => {
                  setLoading(true);
                  setPollTick((t) => t + 1);
                }}
              >
                <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>

            {/* Exception Banners (Cancelled / Failed Delivery / Return) */}
            {order.status === "cancelled" && (
              <div className="flex items-start gap-3 rounded-[12px] border border-destructive/30 bg-red-50/70 p-4 text-xs text-red-900">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <div>
                  <p className="font-semibold">Order Cancelled</p>
                  {order.cancellation?.reason && (
                    <p className="mt-0.5">Reason: {order.cancellation.reason}</p>
                  )}
                </div>
              </div>
            )}

            {(order.status === "delivery_failed" ||
              order.status === "returning_to_origin" ||
              order.status === "returned_to_origin") && (
              <div className="flex items-start gap-3 rounded-[12px] border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">Delivery Update</p>
                  <p className="mt-0.5">
                    {order.failedDelivery?.reason ||
                      "Delivery could not be completed. Please contact DEKOY support if you would like assistance."}
                  </p>
                </div>
              </div>
            )}

            {order.returnStatus && order.returnStatus !== "none" && (
              <div className="rounded-[12px] border border-bottle/25 bg-sage/35 p-4 text-xs text-forest">
                <p className="font-semibold">
                  Return / Exchange Status:{" "}
                  <span className="capitalize">{order.returnStatus.replace(/_/g, " ")}</span>
                </p>
              </div>
            )}

            {/* Mobile-First 6-Step Progress Timeline */}
            {!isException && (
              <ol className="grid gap-3 sm:grid-cols-6">
                {TIMELINE_STEPS.map((step, idx) => {
                  const completed = idx <= currentStepIdx;
                  const isCurrent = idx === currentStepIdx;
                  return (
                    <li
                      key={step.key}
                      className={`flex items-center gap-3 rounded-[12px] border p-3 sm:flex-col sm:text-center ${
                        completed
                          ? "border-bottle/35 bg-sage/35"
                          : "border-line bg-ivory/60"
                      }`}
                    >
                      <span
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          completed
                            ? "bg-bottle text-white"
                            : "bg-subtle text-ink-muted"
                        }`}
                      >
                        {completed ? <CheckCircle2 className="size-4" /> : idx + 1}
                      </span>
                      <span
                        className={`text-xs font-semibold leading-tight ${
                          isCurrent
                            ? "text-bottle"
                            : completed
                              ? "text-forest"
                              : "text-ink-muted"
                        }`}
                      >
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Courier & Tracking Info */}
            {order.courier?.provider && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-ivory p-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <Truck className="mt-0.5 size-4 text-bottle" />
                  <div>
                    <p className="font-semibold text-charcoal">
                      Courier: {order.courier.provider}
                    </p>
                    {order.courier.trackingNumber && (
                      <p className="text-ink-muted">
                        Tracking #: <span className="font-mono">{order.courier.trackingNumber}</span>
                      </p>
                    )}
                  </div>
                </div>
                {order.courier.trackingUrl && (
                  <a
                    href={order.courier.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-bottle px-3 py-1.5 font-semibold text-bottle hover:bg-sage/40"
                  >
                    Courier Tracking
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>
            )}

            {/* Ordered Items & Payment */}
            <div className="grid gap-6 border-t border-line pt-5 sm:grid-cols-2">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Ordered Items
                </p>
                <ul className="divide-y divide-line text-xs">
                  {order.items.map((item) => (
                    <li key={item.sku} className="flex justify-between py-2">
                      <div>
                        <p className="font-semibold text-charcoal">{item.productName}</p>
                        <p className="text-ink-muted">
                          {item.color} · {item.size} × {item.quantity}
                        </p>
                      </div>
                      <span className="font-semibold text-charcoal">
                        {formatMoney(item.lineTotalMinor)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 rounded-[12px] bg-ivory p-4 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-charcoal">
                  <MapPin className="size-3.5 text-bottle" />
                  Delivery &amp; Payment
                </p>
                <p className="text-charcoal">
                  {order.customer.fullName} ({order.customer.phoneMasked ?? order.customer.phone})
                </p>
                <p className="text-ink-muted">
                  {order.customer.addressLine1}
                  {order.customer.area ? `, ${order.customer.area}` : ""}
                  {order.customer.district ? `, ${order.customer.district}` : ""}
                </p>
                <div className="space-y-1 border-t border-line pt-2.5">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Payment</span>
                    <span className="font-semibold text-charcoal">
                      {friendlyPaymentLabel(order.paymentStatus)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-forest">
                    <span>
                      {order.paymentStatus === "paid" ? "Amount Paid" : "Amount Payable"}
                    </span>
                    <span className="text-bottle">{formatMoney(order.totalMinor)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Support Footer */}
            {supportEnabled && (supportPhone || facebookUrl) && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-muted">
                <span>Need help with this order?</span>
                <div className="flex items-center gap-3">
                  {supportPhone && (
                    <a
                      href={`tel:${supportPhone.replace(/[^+\d]/g, "")}`}
                      className="inline-flex items-center gap-1 font-semibold text-charcoal hover:text-bottle"
                    >
                      <Phone className="size-3.5 text-bottle" />
                      {supportPhone}
                    </a>
                  )}
                  {facebookUrl && (
                    <a
                      href={facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-bottle hover:underline"
                    >
                      <MessageCircle className="size-3.5" />
                      Message {storeName}
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
