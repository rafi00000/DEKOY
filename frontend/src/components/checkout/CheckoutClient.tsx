"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote, ShieldCheck, ShoppingBag, Tag, Truck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/money";
import { useBuyNowStore } from "@/stores/useBuyNowStore";
import { selectCartSubtotalMinor, useCartStore } from "@/stores/useCartStore";
import {
  guestCheckoutFormSchema,
  type GuestCheckoutFormValues,
} from "@/validations/checkout";
import type { DeliveryZoneDTO } from "@/types/storefront";

const FALLBACK_ZONES: DeliveryZoneDTO[] = [
  { name: "Inside Dhaka", feeMinor: 8000, estimatedDays: "1-2 days", isActive: true },
  { name: "Outside Dhaka", feeMinor: 15000, estimatedDays: "3-5 days", isActive: true },
];

export function CheckoutClient({
  deliveryZones,
  freeDeliveryThresholdMinor = 0,
}: {
  deliveryZones?: DeliveryZoneDTO[];
  freeDeliveryThresholdMinor?: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBuyNowMode = searchParams.get("mode") === "buy-now";

  const cartItems = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const buyNowItem = useBuyNowStore((s) => s.item);
  const clearBuyNow = useBuyNowStore((s) => s.clear);

  const items = useMemo(
    () => (isBuyNowMode ? (buyNowItem ? [buyNowItem] : []) : cartItems),
    [isBuyNowMode, buyNowItem, cartItems]
  );
  const subtotalMinor = selectCartSubtotalMinor(items);

  const activeZones = useMemo(() => {
    const configured = (deliveryZones ?? []).filter((z) => z.isActive !== false);
    return configured.length > 0 ? configured : FALLBACK_ZONES;
  }, [deliveryZones]);

  const [selectedZoneName, setSelectedZoneName] = useState(
    activeZones[0]?.name ?? "Inside Dhaka"
  );
  const [serverError, setServerError] = useState("");
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountMinor: number;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<GuestCheckoutFormValues>({
    resolver: zodResolver(guestCheckoutFormSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      altPhone: "",
      district: "Dhaka",
      area: "",
      addressLine1: "",
      city: "Dhaka",
      deliveryZoneName: activeZones[0]?.name ?? "Inside Dhaka",
      deliveryNote: "",
      paymentMethod: "cod",
    },
  });

  const selectedZone =
    activeZones.find((z) => z.name === selectedZoneName) ?? activeZones[0];
  const discountMinor = appliedCoupon?.discountMinor ?? 0;
  const netMerchandise = Math.max(0, subtotalMinor - discountMinor);
  const qualifiesFreeDelivery =
    freeDeliveryThresholdMinor > 0 && netMerchandise >= freeDeliveryThresholdMinor;
  const shippingMinor = qualifiesFreeDelivery ? 0 : (selectedZone?.feeMinor ?? 0);
  const totalPayableMinor = Math.max(0, netMerchandise + shippingMinor);

  const handleZoneChange = (zoneName: string) => {
    setSelectedZoneName(zoneName);
    setValue("deliveryZoneName", zoneName);
    if (zoneName.toLowerCase().includes("inside dhaka")) {
      setValue("district", "Dhaka");
      setValue("city", "Dhaka");
    }
  };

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
        toast.error(data.message || "Invalid promo code");
        return;
      }
      setAppliedCoupon({ code: data.code, discountMinor: data.discountMinor });
      toast.success(`Promo code ${data.code} applied (-${formatMoney(data.discountMinor)})`);
    } catch {
      toast.error("Could not validate promo code right now");
    } finally {
      setCouponLoading(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="page-container py-14">
        <EmptyState
          icon={<ShoppingBag className="size-6" />}
          title="Your shopping bag is empty"
          description="Select a piece to continue to checkout."
          action={
            <Button href="/shop" variant="brand" size="pill">
              Continue Shopping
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
          city: values.city || values.district,
          deliveryZoneName: selectedZoneName,
          deliveryMethod: "standard_cod",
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
        setServerError(
          data.message || "Could not place your order. Please review your details."
        );
        return;
      }

      // Only clear the purchased source! Buy Now preserves unrelated Shopping Bag items!
      if (isBuyNowMode) {
        clearBuyNow();
      } else {
        clearCart();
      }

      try {
        sessionStorage.setItem("dekoy:last-order", JSON.stringify(data));
      } catch {
        // ignore storage error
      }
      toast.success(`Order ${data.orderNumber} placed successfully`);
      const tokenQs = data.trackingToken
        ? `?token=${encodeURIComponent(data.trackingToken)}`
        : "";
      router.push(`/orders/${encodeURIComponent(data.orderNumber)}${tokenQs}`);
    } catch {
      setServerError("Network error while placing your order. Please try again.");
    }
  };

  return (
    <div className="page-container py-8 md:py-12">
      <div className="mb-7">
        <p className="eyebrow eyebrow-tick mb-2">
          {isBuyNowMode ? "Express Purchase" : "Shopping Bag"}
        </p>
        <h1 className="section-heading text-3xl sm:text-4xl">Checkout</h1>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid gap-8 lg:grid-cols-12"
      >
        {/* Left Column: Contact, Delivery & Payment */}
        <div className="space-y-6 lg:col-span-7">
          {/* Contact Information */}
          <section className="space-y-4 rounded-[16px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="section-heading text-lg">Contact Information</h2>

            <div className="space-y-1.5">
              <Label htmlFor="fullName">Full Name *</Label>
              <Input
                id="fullName"
                autoComplete="name"
                {...register("fullName")}
                placeholder="Enter your full name"
                aria-invalid={Boolean(errors.fullName)}
              />
              {errors.fullName && (
                <p className="text-xs text-destructive">{errors.fullName.message}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="phone">Mobile Number *</Label>
                <Input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  {...register("phone")}
                  placeholder="017XX-XXXXXX"
                  aria-invalid={Boolean(errors.phone)}
                />
                {errors.phone && (
                  <p className="text-xs text-destructive">{errors.phone.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="altPhone">Alternative Mobile (Optional)</Label>
                <Input
                  id="altPhone"
                  type="tel"
                  {...register("altPhone")}
                  placeholder="018XX-XXXXXX"
                />
              </div>
            </div>
          </section>

          {/* Delivery Information */}
          <section className="space-y-4 rounded-[16px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="section-heading text-lg">Delivery Information</h2>

            {/* Delivery Zone Selector */}
            <div className="space-y-2">
              <Label>Delivery Zone *</Label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {activeZones.map((zone) => {
                  const active = zone.name === selectedZoneName;
                  return (
                    <button
                      key={zone.name}
                      type="button"
                      onClick={() => handleZoneChange(zone.name)}
                      className={`flex items-start justify-between rounded-[12px] border p-3.5 text-left transition-all duration-[150ms] ${
                        active
                          ? "border-bottle bg-sage/35 ring-1 ring-bottle/25"
                          : "border-line-strong bg-ivory/60 hover:border-bottle"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-charcoal">{zone.name}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Est. {zone.estimatedDays}
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-bottle">
                        {qualifiesFreeDelivery ? "Free" : formatMoney(zone.feeMinor)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {freeDeliveryThresholdMinor > 0 && !qualifiesFreeDelivery && (
                <p className="flex items-center gap-1.5 text-xs text-bottle">
                  <Truck className="size-3.5" />
                  Add {formatMoney(freeDeliveryThresholdMinor - netMerchandise)} more for
                  complimentary delivery.
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="district">District *</Label>
                <Input
                  id="district"
                  {...register("district")}
                  onChange={(e) => {
                    register("district").onChange(e);
                    setValue("city", e.target.value);
                  }}
                  placeholder="e.g. Dhaka, Chattogram, Sylhet"
                  aria-invalid={Boolean(errors.district)}
                />
                {errors.district && (
                  <p className="text-xs text-destructive">{errors.district.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="area">Area / Thana *</Label>
                <Input
                  id="area"
                  {...register("area")}
                  placeholder="e.g. Dhanmondi, Banani, Uttara"
                  aria-invalid={Boolean(errors.area)}
                />
                {errors.area && (
                  <p className="text-xs text-destructive">{errors.area.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="addressLine1">Complete Delivery Address *</Label>
              <Input
                id="addressLine1"
                autoComplete="street-address"
                {...register("addressLine1")}
                placeholder="House, Road, Block, Flat / Floor"
                aria-invalid={Boolean(errors.addressLine1)}
              />
              {errors.addressLine1 && (
                <p className="text-xs text-destructive">{errors.addressLine1.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="deliveryNote">Delivery Instructions (Optional)</Label>
              <Textarea
                id="deliveryNote"
                rows={2}
                {...register("deliveryNote")}
                placeholder="Landmark or preferred delivery time"
              />
            </div>
          </section>

          {/* Payment Method */}
          <section className="space-y-3 rounded-[16px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="section-heading text-lg">Payment Method</h2>
            <div className="flex items-start gap-3 rounded-[12px] border border-bottle bg-sage/35 p-4">
              <Banknote className="mt-0.5 size-5 shrink-0 text-bottle" />
              <div>
                <p className="text-sm font-semibold text-charcoal">Cash on Delivery</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Pay when you receive your order.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Order Summary */}
        <aside className="h-fit space-y-4 rounded-[16px] border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5">
          <h2 className="section-heading text-lg">Order Summary</h2>
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.key} className="flex items-center gap-3 py-3">
                <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-[8px] bg-subtle">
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
                    {item.color} · Size {item.size} × {item.quantity}
                  </p>
                </div>
                <p className="text-sm font-semibold text-charcoal">
                  {formatMoney(item.unitPriceMinor * item.quantity)}
                </p>
              </li>
            ))}
          </ul>

          {/* Promo Code */}
          <div className="space-y-2 border-t border-line pt-4">
            <Label htmlFor="checkout-coupon" className="text-xs font-semibold text-charcoal">
              Promo Code
            </Label>
            {appliedCoupon ? (
              <div className="flex items-center justify-between rounded-[10px] border border-bottle/30 bg-sage/35 px-3 py-2 text-xs">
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
                  aria-label="Remove promo code"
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
                  placeholder="Enter promo code"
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
                <span className="font-semibold">-{formatMoney(discountMinor)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-ink-muted">
                Delivery ({selectedZone?.name ?? "Standard"})
              </span>
              <span className="font-semibold">
                {shippingMinor === 0 ? "Free" : formatMoney(shippingMinor)}
              </span>
            </div>
          </div>

          <div className="flex justify-between border-t border-line pt-4 text-base font-bold">
            <span>Total Payable</span>
            <span className="text-bottle">{formatMoney(totalPayableMinor)}</span>
          </div>

          {serverError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {serverError}
            </p>
          )}

          <Button
            type="submit"
            loading={isSubmitting}
            variant="brand"
            size="pill"
            className="w-full"
          >
            Place Order — {formatMoney(totalPayableMinor)}
          </Button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
            <ShieldCheck className="size-3.5 text-bottle" />
            Verified pricing &amp; stock · Pay in cash upon delivery
          </p>
        </aside>
      </form>
    </div>
  );
}
