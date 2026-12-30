"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Minus, Plus, ShoppingBag, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import {
  selectCartCount,
  selectCartSubtotalMinor,
  useCartStore,
} from "@/stores/useCartStore";
import { useUiStore } from "@/stores/useUiStore";

export function CartDrawer() {
  const isOpen = useUiStore((s) => s.isCartOpen);
  const closeCart = useUiStore((s) => s.closeCart);

  const items = useCartStore((s) => s.items);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const count = selectCartCount(items);
  const subtotalMinor = selectCartSubtotalMinor(items);

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeCart()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-full max-w-md bg-ivory p-0"
      >
        <SheetHeader className="flex-row items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <SheetTitle className="section-heading flex items-baseline gap-2 text-2xl">
            Bag
            {count > 0 && (
              <span className="text-sm font-medium text-ink-muted">
                ({count})
              </span>
            )}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Your shopping bag
          </SheetDescription>
          <button
            type="button"
            aria-label="Close bag"
            onClick={closeCart}
            className="flex size-10 items-center justify-center rounded-full bg-surface text-charcoal transition-colors hover:bg-sage/60"
          >
            <X className="size-4.5" />
          </button>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <span className="flex size-18 items-center justify-center rounded-full bg-sage/60 text-forest">
              <ShoppingBag className="size-7" strokeWidth={1.6} />
            </span>
            <h3 className="section-heading text-2xl">Your bag is empty</h3>
            <p className="max-w-xs text-sm text-ink-muted">
              Explore our menswear hoodies, breathable shirts, and knit polos.
            </p>
            <Button href="/shop" onClick={closeCart} variant="brand" size="pill">
              Shop Collection
            </Button>
          </div>
        ) : (
          <>
            <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 sm:px-6">
              {items.map((item) => (
                <li
                  key={item.key}
                  className="flex gap-3.5 rounded-2xl border border-line bg-surface p-3"
                >
                  <Link
                    href={`/products/${item.productSlug}`}
                    onClick={closeCart}
                    className="relative h-28 w-21 shrink-0 overflow-hidden rounded-xl bg-subtle"
                  >
                    {item.image && (
                      <Image
                        src={item.image}
                        alt={item.name}
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/products/${item.productSlug}`}
                        onClick={closeCart}
                        className="line-clamp-2 text-sm font-semibold leading-snug text-charcoal hover:text-bottle"
                      >
                        {item.name}
                      </Link>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeItem(item.key)}
                        className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-subtle hover:text-charcoal"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>

                    <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
                      <span
                        className="inline-block size-2.5 rounded-full border border-line-strong"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      {item.color} · Size {item.size}
                    </p>

                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="flex h-9 items-center rounded-full border border-line-strong bg-ivory">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => updateQuantity(item.key, item.quantity - 1)}
                          className="flex size-9 items-center justify-center rounded-full text-charcoal hover:bg-sage/50"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={item.quantity >= item.maxStock}
                          onClick={() => updateQuantity(item.key, item.quantity + 1)}
                          className="flex size-9 items-center justify-center rounded-full text-charcoal hover:bg-sage/50 disabled:opacity-35"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <p className="text-sm font-semibold text-charcoal">
                        {formatMoney(item.unitPriceMinor * item.quantity)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="border-t border-line bg-surface px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6">
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-muted">Subtotal</span>
                <span className="text-base font-semibold text-charcoal">
                  {formatMoney(subtotalMinor)}
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Cash on Delivery available across Bangladesh.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Button
                  href="/cart"
                  onClick={closeCart}
                  variant="brand-outline"
                  size="pill"
                  className="w-full"
                >
                  View Bag
                </Button>
                <Button
                  href="/checkout"
                  onClick={closeCart}
                  variant="brand"
                  size="pill"
                  className="w-full"
                >
                  Checkout
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
