"use client";

import { useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Clock, MapPin, PackageSearch } from "lucide-react";
import { SuccessCheckmark } from "@/components/motion/SuccessCheckmark";
import { DEKOY_EASE, MOTION_DURATIONS } from "@/lib/motionPresets";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { OrderReceiptDTO } from "@/services/commerce/types";

const noopSubscribe = () => () => {};

function readRawLastOrder(): string | null {
  try {
    return sessionStorage.getItem("dekoy:last-order");
  } catch {
    return null;
  }
}

function parseLastOrder(
  raw: string | null,
  orderNumber: string
): OrderReceiptDTO | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as OrderReceiptDTO;
    return parsed?.orderNumber === orderNumber ? parsed : null;
  } catch {
    return null;
  }
}

const CUSTOMER_STATUS_LABELS: Record<string, string> = {
  pending: "Order Placed — Awaiting Confirmation",
  confirmed: "Confirmed",
  packed: "Packed",
  processing: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  delivery_failed: "Delivery Attempt Unsuccessful",
  returning_to_origin: "Returning to Studio",
  returned_to_origin: "Returned",
  partially_returned: "Partially Returned",
  returned: "Returned",
};

export function OrderConfirmationView({
  initialOrder,
  orderNumber,
}: {
  initialOrder: OrderReceiptDTO | null;
  orderNumber: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const rawSessionOrder = useSyncExternalStore(
    noopSubscribe,
    readRawLastOrder,
    () => null
  );

  const order = initialOrder ?? parseLastOrder(rawSessionOrder, orderNumber);

  if (!order) {
    return (
      <div className="page-container py-20 text-center">
        <p className="eyebrow eyebrow-tick mb-2">Track Your Order</p>
        <h1 className="section-heading text-3xl sm:text-4xl">
          Verification required
        </h1>
        <p className="mt-3 max-w-md mx-auto text-sm text-ink-muted">
          To protect your privacy, please track order{" "}
          <span className="font-semibold text-charcoal">{orderNumber}</span> using your
          tracking link or mobile number.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button href={`/track?orderNumber=${encodeURIComponent(orderNumber)}`} variant="brand" size="pill">
            <PackageSearch className="size-4" />
            Track Order
          </Button>
          <Button href="/shop" variant="brand-outline" size="pill">
            Continue Shopping
          </Button>
        </div>
      </div>
    );
  }

  const trackHref = order.trackingToken
    ? `/track?token=${encodeURIComponent(order.trackingToken)}`
    : `/track?orderNumber=${encodeURIComponent(order.orderNumber)}`;

  const readableStatus =
    CUSTOMER_STATUS_LABELS[order.status] ?? "Order Placed — Awaiting Confirmation";

  return (
    <div className="page-container py-10 md:py-16">
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: prefersReducedMotion ? 0.01 : MOTION_DURATIONS.sectionReveal,
          ease: DEKOY_EASE,
        }}
        className="mx-auto max-w-2xl rounded-[20px] border border-line bg-surface p-6 shadow-[var(--shadow-subtle)] sm:p-10"
      >
        <div className="flex flex-col items-center text-center">
          <SuccessCheckmark size={64} label="Order placed successfully" />
          <p className="eyebrow mt-4 text-bottle">Order Placed Successfully</p>
          <h1 className="section-heading mt-2 text-2xl sm:text-4xl">
            Thank you, {order.customer.fullName}
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Order ID:{" "}
            <span className="font-bold text-charcoal">{order.orderNumber}</span>
          </p>

          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-ivory px-4 py-1.5 text-xs font-semibold text-forest border border-line">
            <Clock className="size-3.5 text-bottle" />
            {readableStatus}
          </div>

          {order.status === "pending" && (
            <p className="mt-2.5 max-w-md text-xs leading-relaxed text-ink-muted">
              Your Cash on Delivery order has been placed and is awaiting confirmation.
              Payment of{" "}
              <span className="font-semibold text-charcoal">
                {formatMoney(order.totalMinor)}
              </span>{" "}
              will be collected upon delivery.
            </p>
          )}
        </div>

        <div className="mt-8 space-y-4 border-t border-line pt-6">
          <h2 className="text-sm font-semibold text-charcoal">Order Summary</h2>
          <ul className="divide-y divide-line">
            {order.items.map((item) => (
              <li key={item.sku} className="flex justify-between py-3 text-sm">
                <div>
                  <p className="font-semibold text-charcoal">{item.productName}</p>
                  <p className="text-xs text-ink-muted">
                    {item.color} · Size {item.size} × {item.quantity}
                  </p>
                </div>
                <p className="font-semibold text-charcoal">
                  {formatMoney(item.lineTotalMinor)}
                </p>
              </li>
            ))}
          </ul>

          <div className="space-y-1.5 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-muted">Subtotal</span>
              <span>{formatMoney(order.subtotalMinor)}</span>
            </div>
            {order.discountMinor > 0 && (
              <div className="flex justify-between text-bottle">
                <span>Discount</span>
                <span>-{formatMoney(order.discountMinor)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-ink-muted">Delivery Charge</span>
              <span>
                {order.shippingMinor === 0 ? "Free" : formatMoney(order.shippingMinor)}
              </span>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-base font-bold">
              <span>Amount Payable (Cash on Delivery)</span>
              <span className="text-bottle">{formatMoney(order.totalMinor)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-[12px] bg-ivory p-4 text-xs text-ink-muted space-y-1">
          <p className="flex items-center gap-1.5 font-semibold text-charcoal">
            <MapPin className="size-3.5 text-bottle" />
            Delivery Information
          </p>
          <p className="text-charcoal">
            {order.customer.addressLine1}
            {order.customer.area ? `, ${order.customer.area}` : ""}
            {order.customer.district ? `, ${order.customer.district}` : `, ${order.customer.city}`}
          </p>
          <p>Contact: {order.customer.phone}</p>
          <p>Payment Method: Cash on Delivery</p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button href={trackHref} variant="brand" size="pill">
            <PackageSearch className="size-4" />
            Track Order
          </Button>
          <Button href="/shop" variant="brand-outline" size="pill">
            Continue Shopping
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
