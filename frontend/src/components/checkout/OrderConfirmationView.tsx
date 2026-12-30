"use client";

import { useSyncExternalStore } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/config/site";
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

export function OrderConfirmationView({
  initialOrder,
  orderNumber,
}: {
  initialOrder: OrderReceiptDTO | null;
  orderNumber: string;
}) {
  const rawSessionOrder = useSyncExternalStore(
    noopSubscribe,
    readRawLastOrder,
    () => null
  );

  const order = initialOrder ?? parseLastOrder(rawSessionOrder, orderNumber);

  if (!order) {
    return (
      <div className="page-container py-20 text-center">
        <p className="eyebrow eyebrow-tick mb-2">Order Lookup</p>
        <h1 className="section-heading text-3xl sm:text-4xl">
          Order not found
        </h1>
        <p className="mt-3 text-sm text-ink-muted">
          We couldn&apos;t find order <span className="font-semibold">{orderNumber}</span>.
        </p>
        <div className="mt-6">
          <Button href="/shop" variant="brand" size="pill">
            Continue Shopping
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container py-12 md:py-16">
      <div className="mx-auto max-w-2xl rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-subtle)] sm:p-10">
        <div className="flex flex-col items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-sage text-forest">
            <CheckCircle2 className="size-7" />
          </div>
          <p className="eyebrow mt-4">Order Received</p>
          <h1 className="section-heading mt-2 text-3xl sm:text-4xl">
            Thank you, {order.customer.fullName}
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Order Number:{" "}
            <span className="font-semibold text-charcoal">{order.orderNumber}</span>
          </p>
          {order.isMockOrder && (
            <span className="mt-3 rounded-full bg-sand px-3 py-1 text-2xs font-semibold text-charcoal">
              Demo / Mock COD Order Record
            </span>
          )}
        </div>

        <div className="mt-8 space-y-4 border-t border-line pt-6">
          <h2 className="text-sm font-semibold text-charcoal">Items Ordered</h2>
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

          <div className="flex justify-between border-t border-line pt-4 text-base font-semibold">
            <span>Total (Cash on Delivery)</span>
            <span className="text-bottle">{formatMoney(order.totalMinor)}</span>
          </div>
        </div>

        <div className="mt-6 rounded-2xl bg-ivory p-4 text-xs text-ink-muted space-y-1">
          <p className="font-semibold text-charcoal">Delivery Details</p>
          <p>{order.customer.addressLine1}, {order.customer.city}</p>
          <p>Phone: {order.customer.phone}</p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button href="/shop" variant="brand" size="pill">
            Continue Shopping
          </Button>
          <Button
            href={SITE_CONFIG.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="brand-outline"
            size="pill"
          >
            <MessageCircle className="size-4" />
            Message DEKOY
          </Button>
        </div>
      </div>
    </div>
  );
}
