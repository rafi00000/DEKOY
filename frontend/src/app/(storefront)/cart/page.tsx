"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatMoney } from "@/lib/money";
import {
  selectCartSubtotalMinor,
  useCartStore,
} from "@/stores/useCartStore";

export default function CartPage() {
  const items = useCartStore((s) => s.items);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const subtotalMinor = selectCartSubtotalMinor(items);

  return (
    <div className="page-container py-10 md:py-14">
      <div className="mb-8">
        <p className="eyebrow eyebrow-tick mb-2">Review</p>
        <h1 className="section-heading text-3xl sm:text-4xl">Your Bag</h1>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="size-6" />}
          title="Your bag is empty"
          description="Explore our menswear hoodies, breathable shirts, and polos to get started."
          action={
            <Button href="/shop" variant="brand" size="pill">
              Continue Shopping
            </Button>
          }
        />
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          <ul className="space-y-4 lg:col-span-8">
            {items.map((item) => (
              <li
                key={item.key}
                className="flex gap-4 rounded-2xl border border-line bg-surface p-4"
              >
                <Link
                  href={`/products/${item.productSlug}`}
                  className="relative h-32 w-24 shrink-0 overflow-hidden rounded-xl bg-subtle"
                >
                  {item.image && (
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/products/${item.productSlug}`}
                        className="text-base font-semibold text-charcoal hover:text-bottle"
                      >
                        {item.name}
                      </Link>
                      <p className="mt-1 text-xs text-ink-muted">
                        {item.color} · Size {item.size}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => removeItem(item.key)}
                      className="rounded-full p-2 text-ink-muted hover:bg-subtle hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>

                  <div className="mt-auto flex items-center justify-between pt-4">
                    <div className="flex h-10 items-center rounded-full border border-line-strong bg-ivory">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => updateQuantity(item.key, item.quantity - 1)}
                        className="flex size-10 items-center justify-center rounded-full hover:bg-sage/40"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={item.quantity >= item.maxStock}
                        onClick={() => updateQuantity(item.key, item.quantity + 1)}
                        className="flex size-10 items-center justify-center rounded-full hover:bg-sage/40 disabled:opacity-35"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <p className="text-base font-semibold text-charcoal">
                      {formatMoney(item.unitPriceMinor * item.quantity)}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside className="h-fit rounded-2xl border border-line bg-surface p-6 lg:col-span-4">
            <h2 className="section-heading text-xl">Order Summary</h2>
            <div className="mt-4 space-y-2.5 border-b border-line pb-4 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-muted">Subtotal</span>
                <span className="font-semibold text-charcoal">
                  {formatMoney(subtotalMinor)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Payment</span>
                <span className="font-medium text-charcoal">Cash on Delivery</span>
              </div>
            </div>
            <div className="mt-4 flex justify-between text-base font-semibold">
              <span>Estimated Total</span>
              <span className="text-bottle">{formatMoney(subtotalMinor)}</span>
            </div>
            <Button
              href="/checkout"
              variant="brand"
              size="pill"
              className="mt-6 w-full"
            >
              Proceed to Checkout
              <ArrowRight className="size-4" />
            </Button>
          </aside>
        </div>
      )}
    </div>
  );
}
