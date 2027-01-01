"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote, MapPin, ShieldCheck, ShoppingBag, Tag, Truck, User, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/motion/LoadingButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/money";
import { useBuyNowStore } from "@/stores/useBuyNowStore";
import { selectCartSubtotalMinor, useCartStore } from "@/stores/useCartStore";
import { useCustomerStore } from "@/stores/useCustomerStore";
import {
  guestCheckoutFormSchema,
  type GuestCheckoutFormValues,
} from "@/validations/checkout";
import type { CustomerAddressDTO } from "@/types/customer";
import type { DeliveryZoneDTO, PaymentMethodConfigDTO } from "@/types/storefront";

export function CheckoutClient({
  deliveryZones,
  paymentMethods,
  freeDeliveryThresholdMinor = 0,
}: {
  deliveryZones?: DeliveryZoneDTO[];
  paymentMethods?: PaymentMethodConfigDTO[];
  freeDeliveryThresholdMinor?: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBuyNowMode = searchParams.get("mode") === "buy-now";

  const cartItems = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const buyNowItem = useBuyNowStore((s) => s.item);
  const clearBuyNow = useBuyNowStore((s) => s.clear);

  const customer = useCustomerStore((s) => s.customer);
  const customerLoaded = useCustomerStore((s) => s.loaded);
  const refreshCustomer = useCustomerStore((s) => s.refresh);

  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [saveAddress, setSaveAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState("Home");
  const [prefilledForCustomerId, setPrefilledForCustomerId] = useState("");

  const items = useMemo(
    () => (isBuyNowMode ? (buyNowItem ? [buyNowItem] : []) : cartItems),
    [isBuyNowMode, buyNowItem, cartItems]
  );
  const subtotalMinor = selectCartSubtotalMinor(items);

  const activeZones = useMemo(() => {
    return (deliveryZones ?? []).filter((z) => z.isActive !== false);
  }, [deliveryZones]);

  const [selectedZoneName, setSelectedZoneName] = useState(
    activeZones[0]?.name ?? ""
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
      city: "",
      deliveryZoneName: activeZones[0]?.name ?? "",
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

  const applySavedAddress = (addr: CustomerAddressDTO) => {
    setSelectedAddressId(addr.id);
    setSaveAddress(false);
    setValue("fullName", addr.recipientName);
    setValue("phone", addr.phone);
    setValue("altPhone", addr.altPhone || "");
    setValue("district", addr.district);
    setValue("city", addr.district);
    setValue("area", addr.area);
    setValue("addressLine1", addr.addressLine1);
    setValue("deliveryNote", addr.deliveryNote || "");
    const isDhaka = addr.district.toLowerCase().includes("dhaka");
    const zoneMatch = activeZones.find((z) =>
      isDhaka
        ? z.name.toLowerCase().includes("inside dhaka")
        : z.name.toLowerCase().includes("outside dhaka")
    );
    if (zoneMatch) {
      setSelectedZoneName(zoneMatch.name);
      setValue("deliveryZoneName", zoneMatch.name);
    }
  };

  useEffect(() => {
    if (!customerLoaded) {
      void refreshCustomer();
    }
  }, [customerLoaded, refreshCustomer]);

  if (customer && prefilledForCustomerId !== customer.id) {
    setPrefilledForCustomerId(customer.id);
    const defAddr =
      customer.addresses.find((a) => a.isDefault) || customer.addresses[0];
    if (defAddr) {
      applySavedAddress(defAddr);
    } else {
      setValue("fullName", customer.fullName);
      setValue("phone", customer.phone);
    }
  }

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

  const payment = paymentMethods?.find(method => method.code === "cod" && method.isActive);
  if (!activeZones.length || !payment) {
    return <p role="status" className="page-container py-16 text-center">Checkout is currently unavailable.</p>;
  }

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
          saveAddress: Boolean(customer && selectedAddressId === "new" && saveAddress),
          addressLabel: addressLabel.trim() || "Home",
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
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow eyebrow-tick mb-2">
            {isBuyNowMode ? "Express Purchase" : "Shopping Bag"}
          </p>
          <h1 className="section-heading text-3xl sm:text-4xl">Checkout</h1>
        </div>
        {!customer ? (
          <Link
            href={`/login?next=${encodeURIComponent(
              isBuyNowMode ? "/checkout?mode=buy-now" : "/checkout"
            )}`}
            className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-4 py-2 text-xs font-semibold text-charcoal hover:border-bottle hover:text-bottle"
          >
            <User className="size-3.5 text-bottle" />
            Have an account? Sign in for faster checkout
          </Link>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-full border border-bottle/25 bg-sage/30 px-4 py-1.5 text-xs font-semibold text-forest">
            <span className="flex size-5 items-center justify-center rounded-full bg-bottle text-[10px] font-bold text-white">
              {customer.initials}
            </span>
            Signed in as {customer.fullName}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid gap-8 lg:grid-cols-12"
      >
        {/* Left Column: Contact, Delivery & Payment */}
        <div className="space-y-6 lg:col-span-7">
          {/* Saved Address Picker for Registered Customers */}
          {customer && customer.addresses.length > 0 && (
            <section className="space-y-3 rounded-[16px] border border-line bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
                  <MapPin className="size-4 text-bottle" />
                  Saved Delivery Addresses
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAddressId("new");
                    setValue("addressLine1", "");
                    setValue("area", "");
                    setValue("deliveryNote", "");
                  }}
                  className="text-xs font-semibold text-bottle hover:underline"
                >
                  + Use a new address
                </button>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {customer.addresses.map((addr) => {
                  const active = selectedAddressId === addr.id;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className={`rounded-xl border p-3.5 text-left text-xs transition ${
                        active
                          ? "border-bottle bg-sage/35 ring-1 ring-bottle/25"
                          : "border-line-strong bg-ivory/60 hover:border-bottle"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-charcoal">{addr.label}</span>
                        {addr.isDefault && (
                          <span className="rounded-full bg-bottle px-2 py-0.5 text-[10px] font-semibold text-white">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-medium text-charcoal">{addr.recipientName}</p>
                      <p className="text-ink-muted">{addr.phone}</p>
                      <p className="mt-0.5 line-clamp-2 text-ink-muted">
                        {addr.addressLine1}, {addr.area}, {addr.district}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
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

            {customer && selectedAddressId === "new" && (
              <div className="space-y-2.5 rounded-xl border border-line bg-ivory/70 p-3.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-charcoal">
                  <input
                    type="checkbox"
                    checked={saveAddress}
                    onChange={(e) => setSaveAddress(e.target.checked)}
                    className="size-4 accent-bottle"
                  />
                  Save this delivery address to my DEKOY account
                </label>
                {saveAddress && (
                  <div className="max-w-xs space-y-1">
                    <Label htmlFor="checkout-addr-label" className="text-xs">
                      Address Label
                    </Label>
                    <Input
                      id="checkout-addr-label"
                      value={addressLabel}
                      onChange={(e) => setAddressLabel(e.target.value)}
                      placeholder="Home, Office, etc."
                      className="h-9 text-xs"
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Payment Method */}
          <section className="space-y-3 rounded-[16px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="section-heading text-lg">Payment Method</h2>
            <div className="flex items-start gap-3 rounded-[12px] border border-bottle bg-sage/35 p-4">
              <Banknote className="mt-0.5 size-5 shrink-0 text-bottle" />
              <div>
                <p className="text-sm font-semibold text-charcoal">{payment.label}</p>
                {payment.description && (
                  <p className="mt-0.5 text-xs text-ink-muted">{payment.description}</p>
                )}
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
                <LoadingButton
                  type="button"
                  variant="brand-outline"
                  size="pill-sm"
                  isLoading={couponLoading}
                  loadingText="Applying..."
                  disabled={couponLoading || !couponInput.trim()}
                  onClick={handleApplyCoupon}
                >
                  Apply
                </LoadingButton>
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

          <LoadingButton
            type="submit"
            isLoading={isSubmitting}
            loadingText="Placing Order..."
            variant="brand"
            size="pill"
            className="w-full"
          >
            Place Order — {formatMoney(totalPayableMinor)}
          </LoadingButton>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
            <ShieldCheck className="size-3.5 text-bottle" />
            Verified pricing &amp; stock · Pay in cash upon delivery
          </p>
        </aside>
      </form>
    </div>
  );
}
