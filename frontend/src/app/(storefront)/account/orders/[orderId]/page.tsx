"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buildImageUrl } from "@/lib/imageLoader";
import { formatMoney } from "@/lib/money";
import { useCartStore } from "@/stores/useCartStore";
import { useUiStore } from "@/stores/useUiStore";
import type { CustomerOrderDTO } from "@/types/customer";
import type { ProductDTO } from "@/types/storefront";

const STEPS = [
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

const FRIENDLY_STATUS: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  packed: "Packed",
  processing: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  delivery_failed: "Delivery Failed",
  returning_to_origin: "Return in Progress",
  returned_to_origin: "Returned",
  partially_returned: "Partially Returned",
  returned: "Returned",
};

const FRIENDLY_PAYMENT: Record<string, string> = {
  unpaid: "Payment Due (COD)",
  partially_paid: "Partially Paid",
  paid: "Paid",
  partially_refunded: "Partially Refunded",
  refunded: "Refunded",
};

export default function CustomerOrderDetailPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const orderNumber = decodeURIComponent(params.orderId || "");

  const addItem = useCartStore((s) => s.addItem);
  const openCart = useUiStore((s) => s.openCart);

  const [order, setOrder] = useState<CustomerOrderDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundErr, setNotFoundErr] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [buyingAgain, setBuyingAgain] = useState(false);

  // Initial load + visibility-aware lightweight polling (paused when tab is hidden)
  useEffect(() => {
    if (!orderNumber) return;
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(
          `/api/customer/orders/${encodeURIComponent(orderNumber)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          if (!cancelled) {
            setNotFoundErr(true);
            setLoading(false);
          }
          return;
        }
        const data = (await res.json()) as CustomerOrderDTO;
        if (!cancelled) {
          setOrder(data);
          setLoading(false);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void load();
      }
    }, 25000);

    const onVis = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [orderNumber]);

  const handleRequestCancel = async () => {
    if (!order || cancelling) return;
    const reason = window.prompt(
      `Cancel order ${order.orderNumber}? Enter a brief reason:`,
      "Changed my mind"
    );
    if (reason === null) return;
    setCancelling(true);
    try {
      const res = await fetch(
        `/api/customer/orders/${encodeURIComponent(order.orderNumber)}/request-cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not cancel this order.");
        return;
      }
      setOrder(data.order);
      toast.success(data.message || "Order cancelled.");
    } catch {
      toast.error("Network error.");
    } finally {
      setCancelling(false);
    }
  };

  // Validate live product availability, variants, stock, and pricing before adding to Shopping Bag
  const handleBuyAgain = async () => {
    if (!order || buyingAgain) return;
    setBuyingAgain(true);
    let addedCount = 0;
    const skipped: string[] = [];

    try {
      for (const item of order.items) {
        if (!item.productSlug) {
          skipped.push(item.productName);
          continue;
        }
        const res = await fetch(
          `/api/products/${encodeURIComponent(item.productSlug)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          skipped.push(item.productName);
          continue;
        }
        const prod = (await res.json()) as ProductDTO;
        const variant = prod.variants.find((v) => v.sku === item.sku);
        if (!variant || variant.stock <= 0) {
          skipped.push(`${item.productName} (${item.color} · ${item.size})`);
          continue;
        }
        const qty = Math.min(item.quantity, variant.stock);
        addItem({
          productId: prod.id,
          productSlug: prod.slug,
          name: prod.name,
          categoryName: prod.categoryName,
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          colorHex: variant.colorHex,
          image: variant.image || prod.images?.[0]?.publicId,
          unitPriceMinor: variant.priceOverrideMinor ?? prod.priceMinor,
          quantity: qty,
          maxStock: variant.stock,
        });
        addedCount += 1;
      }

      if (addedCount > 0) {
        toast.success(
          skipped.length > 0
            ? `Added ${addedCount} item(s) to bag. Unavailable: ${skipped.join(", ")}`
            : `Added ${addedCount} available item(s) to your shopping bag at current pricing.`
        );
        openCart();
      } else {
        toast.error("None of the items from this order are currently in stock.");
      }
    } catch {
      toast.error("Could not check current product availability.");
    } finally {
      setBuyingAgain(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-line bg-surface p-16 text-sm text-ink-muted">
        <Loader2 className="mr-2 size-4 animate-spin text-bottle" />
        Loading order details...
      </div>
    );
  }

  if (notFoundErr || !order) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center space-y-3">
        <p className="text-base font-bold text-charcoal">Order not found</p>
        <p className="text-xs text-ink-muted">
          This order does not belong to your account or could not be located.
        </p>
        <Button href="/account/orders" variant="brand" size="pill-sm">
          Back to My Orders
        </Button>
      </div>
    );
  }

  const normalizedStepKey =
    order.status === "processing"
      ? "packed"
      : order.status === "out_for_delivery"
        ? "shipped"
        : order.status;
  const currentIdx = STEPS.findIndex((s) => s.key === normalizedStepKey);
  const isExceptionState = [
    "cancelled",
    "delivery_failed",
    "returning_to_origin",
    "returned_to_origin",
    "partially_returned",
    "returned",
  ].includes(order.status);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/account/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-bottle"
        >
          <ArrowLeft className="size-3.5" />
          Back to My Orders
        </Link>
        <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
          <RefreshCw className="size-3 text-bottle" />
          Live status sync
        </span>
      </div>

      {/* Header & Contextual Actions */}
      <div className="rounded-2xl border border-line bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-2xl font-bold text-forest">
                {order.orderNumber}
              </h1>
              <Badge variant={order.status === "delivered" ? "default" : isExceptionState ? "destructive" : "sage"}>
                {FRIENDLY_STATUS[order.status] || order.status}
              </Badge>
              <Badge variant={order.paymentStatus === "paid" ? "default" : "sand"}>
                {FRIENDLY_PAYMENT[order.paymentStatus] || order.paymentStatus}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Ordered on{" "}
              {new Date(order.createdAt).toLocaleString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/Dhaka",
              })}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`/account/print/invoice/${encodeURIComponent(order.orderNumber)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 text-xs font-semibold text-charcoal hover:border-bottle hover:text-bottle"
            >
              <Printer className="size-3.5" />
              View / Download Invoice
            </a>
            {order.trackingToken && (
              <Button
                href={`/track?order=${encodeURIComponent(order.orderNumber)}&token=${encodeURIComponent(order.trackingToken)}`}
                variant="brand-outline"
                size="pill-sm"
              >
                <Truck className="size-3.5" />
                Track Order
              </Button>
            )}
            <Button
              type="button"
              variant="brand"
              size="pill-sm"
              disabled={buyingAgain}
              onClick={handleBuyAgain}
            >
              <ShoppingBag className="size-3.5" />
              {buyingAgain ? "Checking Stock..." : "Buy Again"}
            </Button>
          </div>
        </div>

        {/* Contextual Secondary Actions */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
          {order.canRequestCancel && (
            <Button
              type="button"
              variant="ghost"
              size="pill-sm"
              disabled={cancelling}
              onClick={handleRequestCancel}
              className="border border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <XCircle className="size-3.5" />
              {cancelling ? "Cancelling..." : "Request Cancellation"}
            </Button>
          )}
          {order.canRequestReturn && (
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              onClick={() =>
                router.push(
                  `/account/returns?order=${encodeURIComponent(order.orderNumber)}`
                )
              }
            >
              <RotateCcw className="size-3.5" />
              Request Return / Exchange
            </Button>
          )}
          <Button href="/contact" variant="ghost" size="pill-sm">
            <MessageCircle className="size-3.5" />
            Contact Support
          </Button>
        </div>
      </div>

      {/* Live Progress Timeline */}
      <div className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="mb-4 text-sm font-bold text-charcoal">Order Progress</h2>
        {!isExceptionState ? (
          <ol className="grid gap-3 sm:grid-cols-6">
            {STEPS.map((step, idx) => {
              const completed = currentIdx >= idx;
              return (
                <li
                  key={step.key}
                  className={`rounded-xl border p-3 text-xs ${
                    completed
                      ? "border-bottle/40 bg-sage/30 text-forest"
                      : "border-line bg-ivory text-ink-muted"
                  }`}
                >
                  <CheckCircle2
                    className={`mb-1.5 size-4 ${
                      completed ? "text-bottle" : "text-line-strong"
                    }`}
                  />
                  <p className="font-semibold leading-tight">{step.label}</p>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="rounded-xl border border-destructive/25 bg-destructive/[0.04] p-4 text-sm font-semibold text-destructive">
            Current Status: {FRIENDLY_STATUS[order.status] || order.status}
          </div>
        )}

        {order.courier?.provider && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-ivory px-4 py-3 text-xs">
            <div>
              <span className="font-semibold text-charcoal">
                Courier: {order.courier.provider}
              </span>
              {order.courier.trackingNumber && (
                <span className="ml-2 text-ink-muted">
                  Tracking: {order.courier.trackingNumber}
                </span>
              )}
            </div>
            {order.courier.trackingUrl && (
              <a
                href={order.courier.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-bottle hover:underline"
              >
                Open Courier Tracking
                <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Items, Delivery Address Snapshot & Totals */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-surface p-6 lg:col-span-7">
          <h2 className="mb-4 text-sm font-bold text-charcoal">Ordered Items</h2>
          <ul className="divide-y divide-line">
            {order.items.map((item, idx) => (
              <li key={`${item.sku}-${idx}`} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-subtle">
                  <Image
                    src={buildImageUrl(item.image || "", 160)}
                    alt={item.productName}
                    fill
                    sizes="48px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  {item.productSlug ? (
                    <Link
                      href={`/products/${item.productSlug}`}
                      className="text-sm font-semibold text-charcoal hover:text-bottle hover:underline"
                    >
                      {item.productName}
                    </Link>
                  ) : (
                    <p className="text-sm font-semibold text-charcoal">{item.productName}</p>
                  )}
                  <p className="text-xs text-ink-muted">
                    {item.color} · Size {item.size} · {item.quantity} ×{" "}
                    {formatMoney(item.unitPriceMinor)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-charcoal">
                  {formatMoney(item.lineTotalMinor)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-2 text-xs">
            <h2 className="text-sm font-bold text-charcoal">Bill Summary</h2>
            <div className="flex justify-between text-ink-muted">
              <span>Subtotal</span>
              <span>{formatMoney(order.subtotalMinor)}</span>
            </div>
            {order.discountMinor > 0 && (
              <div className="flex justify-between text-bottle">
                <span>Discount</span>
                <span>-{formatMoney(order.discountMinor)}</span>
              </div>
            )}
            <div className="flex justify-between text-ink-muted">
              <span>Delivery</span>
              <span>{order.shippingMinor === 0 ? "Free" : formatMoney(order.shippingMinor)}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2.5 text-base font-bold text-forest">
              <span>Total</span>
              <span>{formatMoney(order.totalMinor)}</span>
            </div>
            {(order.refundMinor ?? 0) > 0 && (
              <div className="flex justify-between text-destructive">
                <span>Refunded</span>
                <span>-{formatMoney(order.refundMinor ?? 0)}</span>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 space-y-1 text-xs text-ink-muted">
            <h2 className="mb-2 text-sm font-bold text-charcoal">Delivery Address</h2>
            <p className="font-semibold text-charcoal">{order.customer.fullName}</p>
            <p>{order.customer.phone}</p>
            <p>
              {order.customer.addressLine1}
              {order.customer.area ? `, ${order.customer.area}` : ""}
              {order.customer.district
                ? `, ${order.customer.district}`
                : `, ${order.customer.city}`}
            </p>
            {order.customer.deliveryNote && (
              <p className="pt-1 italic">Note: {order.customer.deliveryNote}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
