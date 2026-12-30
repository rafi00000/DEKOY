"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Banknote, ShoppingBag, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COMMERCE_CONFIG } from "@/config/site";
import { formatMoney } from "@/lib/money";
import {
  selectCartSubtotalMinor,
  useCartStore,
} from "@/stores/useCartStore";
import {
  guestCheckoutFormSchema,
  type GuestCheckoutFormValues,
} from "@/validations/checkout";

export default function CheckoutPage() {
  const router = useRouter();
  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const subtotalMinor = selectCartSubtotalMinor(items);

  const [serverError, setServerError] = useState("");
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountMinor: number;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponLoading(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          subtotalMinor,
          items: items.map((i) => ({
            productId: i.productId,
            lineTotalMinor: i.unitPriceMinor * i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        toast.error(data.message || "Invalid coupon code");
        return;
      }
      setAppliedCoupon({ code: data.code, discountMinor: data.discountMinor });
      toast.success(`Coupon ${data.code} applied (-${formatMoney(data.discountMinor)})`);
    } catch {
      toast.error("Could not validate coupon right now");
    } finally {
      setCouponLoading(false);
    }
  };

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<GuestCheckoutFormValues>({
    resolver: zodResolver(guestCheckoutFormSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      addressLine1: "",
      city: "Dhaka",
      deliveryNote: "",
      paymentMethod: "cod",
    },
  });

  if (items.length === 0) {
    return (
      <div className="page-container py-14">
        <EmptyState
          icon={<ShoppingBag className="size-6" />}
          title="Your bag is empty"
          description="Add a piece to your bag before checking out."
          action={
            <Button href="/shop" variant="brand" size="pill">
              Browse Shop
            </Button>
          }
        />
      </div>
    );
  }

  const onSubmit = async (values: GuestCheckoutFormValues) => {
    setServerError("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          idempotencyKey,
          discountCode: appliedCoupon?.code,
          items: items.map((i) => ({
            productId: i.productId,
            sku: i.sku,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.message || "Could not place order. Please review your details.");
        return;
      }

      clearCart();
      try {
        sessionStorage.setItem("dekoy:last-order", JSON.stringify(data));
      } catch {
        // ignore storage error
      }
      toast.success(`Order ${data.orderNumber} received`);
      router.push(`/orders/${encodeURIComponent(data.orderNumber)}`);
    } catch {
      setServerError("Network error while placing order. Please try again.");
    }
  };

  return (
    <div className="page-container py-10 md:py-14">
      <div className="mb-8">
        <p className="eyebrow eyebrow-tick mb-2">Guest Checkout</p>
        <h1 className="section-heading text-3xl sm:text-4xl">
          Delivery & Confirmation
        </h1>
      </div>

      {/* Clearly labeled Mock Commerce Mode notice */}
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-bottle/25 bg-sage/45 p-4 text-xs text-forest sm:text-sm">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-bottle" />
        <p>
          <strong>Demo / COD Checkout Mode:</strong> Orders are validated and recorded via DEKOY&apos;s server-side Mock Commerce Adapter for Cash on Delivery. No online card payment is charged.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid gap-8 lg:grid-cols-12"
      >
        <div className="space-y-6 lg:col-span-7">
          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="section-heading text-xl">Recipient Details</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full Name *</Label>
                <Input
                  id="fullName"
                  {...register("fullName")}
                  placeholder="Your full name"
                  aria-invalid={Boolean(errors.fullName)}
                />
                {errors.fullName && (
                  <p className="text-xs text-destructive">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone Number *</Label>
                <Input
                  id="phone"
                  type="tel"
                  {...register("phone")}
                  placeholder="017XX-XXXXXX"
                  aria-invalid={Boolean(errors.phone)}
                />
                {errors.phone && (
                  <p className="text-xs text-destructive">{errors.phone.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="addressLine1">Delivery Address *</Label>
              <Input
                id="addressLine1"
                {...register("addressLine1")}
                placeholder="House, Road, Area / Block"
                aria-invalid={Boolean(errors.addressLine1)}
              />
              {errors.addressLine1 && (
                <p className="text-xs text-destructive">{errors.addressLine1.message}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="city">City / District *</Label>
                <Input
                  id="city"
                  {...register("city")}
                  placeholder="Dhaka"
                  aria-invalid={Boolean(errors.city)}
                />
                {errors.city && (
                  <p className="text-xs text-destructive">{errors.city.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="deliveryNote">Delivery Note (Optional)</Label>
              <Textarea
                id="deliveryNote"
                rows={2}
                {...register("deliveryNote")}
                placeholder="Any landmark or preferred delivery time"
              />
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="section-heading text-xl">Payment Method</h2>
            <div className="flex items-start gap-3 rounded-xl border border-bottle bg-sage/35 p-4">
              <Banknote className="mt-0.5 size-5 shrink-0 text-bottle" />
              <div>
                <p className="text-sm font-semibold text-charcoal">
                  {COMMERCE_CONFIG.paymentMethods[0].label}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {COMMERCE_CONFIG.paymentMethods[0].description}
                </p>
              </div>
            </div>
          </section>
        </div>

        <aside className="h-fit space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-5">
          <h2 className="section-heading text-xl">Order Summary</h2>
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.key} className="flex items-center gap-3 py-3">
                <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-subtle">
                  {item.image && (
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-charcoal">
                    {item.name}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {item.color} · {item.size} × {item.quantity}
                  </p>
                </div>
                <p className="text-sm font-semibold text-charcoal">
                  {formatMoney(item.unitPriceMinor * item.quantity)}
                </p>
              </li>
            ))}
          </ul>

          {/* Promo / Coupon Code */}
          <div className="space-y-2 border-t border-line pt-4">
            <Label htmlFor="checkout-coupon" className="text-xs font-semibold text-charcoal">
              Promo / Coupon Code
            </Label>
            {appliedCoupon ? (
              <div className="flex items-center justify-between rounded-xl border border-bottle/30 bg-sage/35 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-forest">
                  <Tag className="size-3.5 text-bottle" />
                  {appliedCoupon.code} (-{formatMoney(appliedCoupon.discountMinor)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput("");
                  }}
                  aria-label="Remove coupon"
                  className="text-ink-muted hover:text-charcoal"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  id="checkout-coupon"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. DEKOY10)"
                  className="h-10 text-xs"
                />
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill-sm"
                  disabled={couponLoading || !couponInput.trim()}
                  onClick={handleApplyCoupon}
                >
                  {couponLoading ? "..." : "Apply"}
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-muted">Subtotal</span>
              <span className="font-semibold">{formatMoney(subtotalMinor)}</span>
            </div>
            {appliedCoupon && (
              <div className="flex justify-between text-bottle">
                <span>Discount ({appliedCoupon.code})</span>
                <span className="font-semibold">
                  -{formatMoney(appliedCoupon.discountMinor)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-ink-muted">Delivery</span>
              <span className="text-xs text-ink-muted">
                {COMMERCE_CONFIG.shippingNote}
              </span>
            </div>
          </div>

          <div className="flex justify-between border-t border-line pt-4 text-base font-semibold">
            <span>Total</span>
            <span className="text-bottle">
              {formatMoney(Math.max(0, subtotalMinor - (appliedCoupon?.discountMinor ?? 0)))}
            </span>
          </div>

          {serverError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {serverError}
            </p>
          )}

          <Button
            type="submit"
            disabled={isSubmitting}
            variant="brand"
            size="pill"
            className="w-full"
          >
            {isSubmitting ? "Placing Order..." : "Place COD Order"}
          </Button>
        </aside>
      </form>
    </div>
  );
}
