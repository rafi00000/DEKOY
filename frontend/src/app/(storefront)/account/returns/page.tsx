"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/money";
import type { CustomerOrderDTO, CustomerReturnDTO } from "@/types/customer";

const RETURN_REASONS = [
  "Size or fit issue",
  "Defective or damaged item",
  "Wrong item or variant received",
  "Color or fabric different than expected",
  "Other",
];

const RETURN_STATUS_LABEL: Record<string, string> = {
  requested: "Requested",
  approved: "Approved",
  rejected: "Rejected",
  in_transit: "Returning",
  received: "Received",
  under_inspection: "Under Inspection",
  completed: "Completed",
};

function AccountReturnsInner() {
  const searchParams = useSearchParams();
  const preselectedOrder = searchParams.get("order") || "";

  const [returns, setReturns] = useState<CustomerReturnDTO[]>([]);
  const [eligibleOrders, setEligibleOrders] = useState<CustomerOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [formOpen, setFormOpen] = useState(Boolean(preselectedOrder));
  const [orderNumber, setOrderNumber] = useState(preselectedOrder);
  const [reqType, setReqType] = useState<"return" | "exchange">("exchange");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [customerNote, setCustomerNote] = useState("");
  const [replacementVariant, setReplacementVariant] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/customer/returns", { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
      fetch("/api/customer/orders?filter=delivered&limit=30", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : { orders: [] }
      ),
    ])
      .then(([retList, ordPayload]) => {
        if (cancelled) return;
        setReturns(Array.isArray(retList) ? retList : []);
        const delivered = (ordPayload.orders || []) as CustomerOrderDTO[];
        setEligibleOrders(delivered);
        if (!orderNumber && delivered[0]) {
          setOrderNumber(delivered[0].orderNumber);
          setSku(delivered[0].items[0]?.sku || "");
        } else if (orderNumber) {
          const found = delivered.find((o) => o.orderNumber === orderNumber);
          if (found && !sku) setSku(found.items[0]?.sku || "");
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick, orderNumber, sku]);

  const selectedOrder = eligibleOrders.find((o) => o.orderNumber === orderNumber) || null;
  const selectedItem = selectedOrder?.items.find((i) => i.sku === sku) || selectedOrder?.items[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !selectedItem || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/customer/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: selectedOrder.orderNumber,
          type: reqType,
          reason,
          customerNote: customerNote.trim(),
          requestedReplacementVariant:
            reqType === "exchange" ? replacementVariant.trim() : "",
          items: [{ sku: selectedItem.sku, quantity }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not submit return request.");
        return;
      }
      toast.success(data.message || "Request submitted for review.");
      setFormOpen(false);
      setCustomerNote("");
      setReplacementVariant("");
      setLoading(true);
      setReloadTick((t) => t + 1);
    } catch {
      toast.error("Network error.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-6">
        <div>
          <p className="eyebrow eyebrow-tick mb-1">After-Sales Care</p>
          <h1 className="section-heading text-2xl">Returns &amp; Exchanges ({returns.length})</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Submit return or size-exchange requests for delivered orders. All requests are reviewed
            by DEKOY before pickup and inspection.
          </p>
        </div>
        <Button
          type="button"
          variant="brand"
          size="pill-sm"
          disabled={eligibleOrders.length === 0}
          onClick={() => setFormOpen(true)}
        >
          <Plus className="size-4" />
          New Request
        </Button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-bottle/30 bg-surface p-6"
        >
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-base font-bold text-charcoal">Request Return or Exchange</h2>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setFormOpen(false)}
            >
              <X className="size-4" />
            </Button>
          </div>

          {eligibleOrders.length === 0 ? (
            <p className="text-xs text-ink-muted">
              Only delivered orders are eligible for return or exchange requests.
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ret-ord">Delivered Order *</Label>
                  <select
                    id="ret-ord"
                    value={orderNumber}
                    onChange={(e) => {
                      const nextNum = e.target.value;
                      setOrderNumber(nextNum);
                      const found = eligibleOrders.find((o) => o.orderNumber === nextNum);
                      setSku(found?.items[0]?.sku || "");
                      setQuantity(1);
                    }}
                    className="flex h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm"
                  >
                    {eligibleOrders.map((o) => (
                      <option key={o.orderNumber} value={o.orderNumber}>
                        {o.orderNumber} ({formatMoney(o.totalMinor)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ret-type">Request Type *</Label>
                  <select
                    id="ret-type"
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value as "return" | "exchange")}
                    className="flex h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm"
                  >
                    <option value="exchange">Size / Variant Exchange</option>
                    <option value="return">Return for Refund</option>
                  </select>
                </div>
              </div>

              {selectedOrder && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="ret-item">Item *</Label>
                    <select
                      id="ret-item"
                      value={selectedItem?.sku || ""}
                      onChange={(e) => {
                        setSku(e.target.value);
                        setQuantity(1);
                      }}
                      className="flex h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm"
                    >
                      {selectedOrder.items.map((it) => (
                        <option key={it.sku} value={it.sku}>
                          {it.productName} ({it.color} · Size {it.size}) — Qty {it.quantity}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ret-qty">Quantity *</Label>
                    <Input
                      id="ret-qty"
                      type="number"
                      min={1}
                      max={selectedItem?.quantity || 1}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ret-reason">Reason *</Label>
                  <select
                    id="ret-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="flex h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm"
                  >
                    {RETURN_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {reqType === "exchange" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="ret-rep">Requested Replacement Size / Color</Label>
                    <Input
                      id="ret-rep"
                      value={replacementVariant}
                      onChange={(e) => setReplacementVariant(e.target.value)}
                      placeholder="e.g. Bottle Green · Size XL"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ret-note">Additional Explanation (Optional)</Label>
                <Textarea
                  id="ret-note"
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Share any details to help our team assist you faster."
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-line pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="pill-sm"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="brand" size="pill-sm" disabled={submitting}>
                  {submitting && <Loader2 className="size-3.5 animate-spin" />}
                  Submit Request
                </Button>
              </div>
            </>
          )}
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-line bg-surface p-14 text-sm text-ink-muted">
          <Loader2 className="mr-2 size-4 animate-spin text-bottle" />
          Loading return requests...
        </div>
      ) : returns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-12 text-center">
          <RotateCcw className="mx-auto size-7 text-bottle" />
          <p className="mt-3 text-sm font-semibold text-charcoal">No return or exchange requests</p>
          <p className="mt-1 text-xs text-ink-muted">
            When you submit a return or size exchange for a delivered order, you can follow its
            progress here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {returns.map((r) => (
            <div key={r.id} className="rounded-2xl border border-line bg-surface p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-sm font-bold text-forest">{r.returnNumber}</span>
                  <span className="ml-2 text-xs text-ink-muted">Order {r.orderNumber}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="capitalize">
                    {r.type}
                  </Badge>
                  <Badge
                    variant={
                      r.status === "completed"
                        ? "default"
                        : r.status === "rejected"
                          ? "destructive"
                          : "sage"
                    }
                  >
                    {RETURN_STATUS_LABEL[r.status] || r.status}
                  </Badge>
                </div>
              </div>
              <p className="text-xs text-charcoal">
                <strong>Reason:</strong> {r.reason}
                {r.requestedReplacementVariant && (
                  <span className="ml-2 text-bottle">
                    · Requested: {r.requestedReplacementVariant}
                  </span>
                )}
              </p>
              <ul className="space-y-1 text-xs text-ink-muted">
                {r.items.map((it, idx) => (
                  <li key={idx}>
                    {it.productName} ({it.color} · Size {it.size}) × {it.quantity}
                  </li>
                ))}
              </ul>
              {r.refundAmountMinor > 0 && (
                <p className="text-xs font-semibold text-bottle">
                  Refund Processed: {formatMoney(r.refundAmountMinor)}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AccountReturnsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-line bg-surface p-12 text-center text-sm text-ink-muted">
          Loading returns...
        </div>
      }
    >
      <AccountReturnsInner />
    </Suspense>
  );
}
