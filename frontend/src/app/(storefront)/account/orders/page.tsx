"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Link2, Loader2, Package, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildImageUrl } from "@/lib/imageLoader";
import { formatMoney } from "@/lib/money";
import type { CustomerOrderDTO } from "@/types/customer";

const FILTERS = [
  { key: "all", label: "All Orders" },
  { key: "active", label: "Active Orders" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
  { key: "returned", label: "Returned" },
] as const;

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
  unpaid: "Payment Due",
  partially_paid: "Partially Paid",
  paid: "Paid",
  partially_refunded: "Partially Refunded",
  refunded: "Refunded",
};

export default function AccountOrdersPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<CustomerOrderDTO[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  // Secure Guest Order Claiming Modal
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimOrderNumber, setClaimOrderNumber] = useState("");
  const [claimToken, setClaimToken] = useState("");
  const [claimPhone, setClaimPhone] = useState("");
  const [claimArea, setClaimArea] = useState("");
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/customer/orders?filter=${filter}&page=${page}&limit=10`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setOrders(data.orders || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, page, reloadTick]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (claiming) return;
    setClaiming(true);
    try {
      const res = await fetch("/api/customer/orders/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: claimOrderNumber.trim(),
          trackingToken: claimToken.trim(),
          phone: claimPhone.trim(),
          areaOrDistrict: claimArea.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not verify ownership for this order.");
        return;
      }
      toast.success(data.message || "Previous order linked to your account.");
      setClaimOpen(false);
      setClaimOrderNumber("");
      setClaimToken("");
      setClaimPhone("");
      setClaimArea("");
      setLoading(true);
      setReloadTick((t) => t + 1);
    } catch {
      toast.error("Network error while claiming order.");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-6">
        <div>
          <p className="eyebrow eyebrow-tick mb-1">Order History</p>
          <h1 className="section-heading text-2xl">My Orders ({total})</h1>
        </div>
        <Button
          type="button"
          variant="brand-outline"
          size="pill-sm"
          onClick={() => setClaimOpen(true)}
        >
          <Link2 className="size-3.5" />
          Link Previous Order
        </Button>
      </div>

      {/* Filter Pills */}
      <div className="rail-hidden flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => {
              setFilter(f.key);
              setPage(1);
              setLoading(true);
            }}
            className={`h-9 shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors ${
              filter === f.key
                ? "border-bottle bg-bottle text-white"
                : "border-line-strong bg-surface text-charcoal hover:border-bottle"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-line bg-surface p-14 text-sm text-ink-muted">
          <Loader2 className="mr-2 size-4 animate-spin text-bottle" />
          Loading your orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-12 text-center">
          <Package className="mx-auto size-7 text-bottle" />
          <p className="mt-3 text-sm font-semibold text-charcoal">No orders found</p>
          <p className="mt-1 text-xs text-ink-muted">
            {filter === "all"
              ? "Orders you place while signed in — or previous orders you link — appear here."
              : "No orders match this filter yet."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button href="/shop" variant="brand" size="pill-sm">
              Explore Collection
            </Button>
            {filter === "all" && (
              <Button
                type="button"
                variant="brand-outline"
                size="pill-sm"
                onClick={() => setClaimOpen(true)}
              >
                Link a Guest Order
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.orderNumber}
              className="rounded-2xl border border-line bg-surface p-5 transition hover:border-bottle/40"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
                <div>
                  <Link
                    href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                    className="font-mono text-base font-bold text-forest hover:text-bottle hover:underline"
                  >
                    {order.orderNumber}
                  </Link>
                  <p className="text-xs text-ink-muted">
                    Placed on{" "}
                    {new Date(order.createdAt).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      timeZone: "Asia/Dhaka",
                    })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      order.status === "delivered"
                        ? "default"
                        : order.status === "cancelled" || order.status === "returned"
                          ? "destructive"
                          : "sage"
                    }
                  >
                    {FRIENDLY_STATUS[order.status] || order.status}
                  </Badge>
                  <Badge variant={order.paymentStatus === "paid" ? "default" : "sand"}>
                    {FRIENDLY_PAYMENT[order.paymentStatus] || order.paymentStatus}
                  </Badge>
                  {order.returnStatus && order.returnStatus !== "none" && (
                    <Badge variant="outline">
                      Return: {order.returnStatus.replace(/_/g, " ")}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {order.items.map((item, idx) => (
                  <div key={`${item.sku}-${idx}`} className="flex items-center gap-3.5">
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
                      <p className="truncate text-sm font-semibold text-charcoal">
                        {item.productName}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {item.color} · Size {item.size} · Qty {item.quantity}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-charcoal">
                      {formatMoney(item.lineTotalMinor)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5">
                <p className="text-sm font-bold text-forest">
                  Total: {formatMoney(order.totalMinor)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                    variant="brand"
                    size="pill-sm"
                  >
                    View Order Details
                  </Button>
                </div>
              </div>
            </div>
          ))}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill-sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => p - 1);
                    setLoading(true);
                  }}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill-sm"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => p + 1);
                    setLoading(true);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Secure Guest Order Linking Modal */}
      {claimOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !claiming) setClaimOpen(false);
          }}
        >
          <form
            onSubmit={handleClaim}
            className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Search className="size-4 text-bottle" />
                <h2 className="text-base font-bold text-charcoal">Link a Previous Order</h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setClaimOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <p className="text-xs leading-relaxed text-ink-muted">
              To protect your privacy, linking a past guest order requires the{" "}
              <strong>Order ID</strong> plus either your secure <strong>Tracking Token</strong> OR
              both the <strong>Mobile Number</strong> and <strong>Delivery Area/District</strong>{" "}
              used at checkout.
            </p>

            <div className="space-y-1.5">
              <Label htmlFor="claim-num">Order ID *</Label>
              <Input
                id="claim-num"
                required
                value={claimOrderNumber}
                onChange={(e) => setClaimOrderNumber(e.target.value)}
                placeholder="e.g. DK-10001"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="claim-tok">Tracking Token (if you have your tracking link)</Label>
              <Input
                id="claim-tok"
                value={claimToken}
                onChange={(e) => setClaimToken(e.target.value)}
                placeholder="Optional if verifying with phone + area below"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="claim-phone">Checkout Mobile Number</Label>
                <Input
                  id="claim-phone"
                  value={claimPhone}
                  onChange={(e) => setClaimPhone(e.target.value)}
                  placeholder="017XX-XXXXXX"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="claim-area">Delivery Area / District</Label>
                <Input
                  id="claim-area"
                  value={claimArea}
                  onChange={(e) => setClaimArea(e.target.value)}
                  placeholder="e.g. Banani or Dhaka"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-3">
              <Button
                type="button"
                variant="ghost"
                size="pill-sm"
                onClick={() => setClaimOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="brand" size="pill-sm" disabled={claiming}>
                {claiming ? "Verifying..." : "Verify & Link Order"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
