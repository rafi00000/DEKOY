"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  RotateCcw,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { LoadingButton } from "@/components/motion/LoadingButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/money";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";

const CANCEL_REASONS = [
  "Customer requested cancellation",
  "Customer unreachable",
  "Incorrect order information",
  "Product unavailable",
  "Duplicate order",
  "Other",
];

const RETURN_REASONS = [
  "Customer refused delivery",
  "Customer unreachable (failed delivery)",
  "Size or fit issue",
  "Customer changed mind",
  "Damaged or defective item",
  "Wrong item delivered",
  "Other",
];

const COURIER_PROVIDERS = [
  "",
  "Steadfast Courier",
  "Pathao Courier",
  "RedX",
  "Paperfly",
  "Sundarban Courier",
  "SA Paribahan",
  "In-House Delivery",
];

/* ---------- 1. Ship Order Modal (Optional Courier Info) ---------- */
export function ShipOrderModal({
  order,
  onClose,
  onCompleted,
}: {
  order: AdminOrder;
  onClose: () => void;
  onCompleted: (updated: AdminOrder) => void;
}) {
  const [provider, setProvider] = useState(order.courier?.provider ?? "");
  const [tracking, setTracking] = useState(
    order.courier?.trackingNumber || order.courier?.consignmentId || ""
  );
  const [trackingUrl, setTrackingUrl] = useState(order.courier?.trackingUrl ?? "");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "shipped",
          courier: {
            provider: provider.trim(),
            consignmentId: tracking.trim(),
            trackingNumber: tracking.trim(),
            trackingUrl: trackingUrl.trim(),
          },
          statusNote: provider.trim()
            ? `Order shipped via ${provider.trim()}`
            : "Order marked as shipped",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not mark order as shipped.");
        return;
      }
      onCompleted(data as AdminOrder);
      toast.success(`Order ${order.orderNumber} marked as Shipped.`);
      onClose();
    } catch {
      toast.error("Network error while updating order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ship-order-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full bg-sage text-forest">
              <Truck className="size-4.5" />
            </span>
            <div>
              <h3 id="ship-order-title" className="text-base font-bold text-charcoal">
                Mark {order.orderNumber} as Shipped
              </h3>
              <p className="text-xs text-ink-muted">
                Courier tracking details are optional — you can ship immediately or add them now.
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" disabled={submitting} onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="ship-provider">Courier Provider (Optional)</Label>
            <select
              id="ship-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm text-charcoal"
            >
              {COURIER_PROVIDERS.map((p) => (
                <option key={p || "none"} value={p}>
                  {p || "Select courier (optional)"}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ship-tracking">Consignment ID / Tracking Number (Optional)</Label>
            <Input
              id="ship-tracking"
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="e.g. STF-904821"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ship-url">Tracking URL (Optional)</Label>
            <Input
              id="ship-url"
              type="url"
              value={trackingUrl}
              onChange={(e) => setTrackingUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            variant="admin"
            size="sm"
            isLoading={submitting}
            loadingText="Updating..."
          >
            <Truck className="size-3.5" />
            Mark as Shipped
          </LoadingButton>
        </div>
      </form>
    </div>
  );
}

/* ---------- 2. Mark as Paid Confirmation Modal ---------- */
export function MarkAsPaidModal({
  order,
  onClose,
  onCompleted,
}: {
  order: AdminOrder;
  onClose: () => void;
  onCompleted: (updated: AdminOrder) => void;
}) {
  const remainingMinor = Math.max(
    0,
    (order.totalMinor || 0) - (order.paymentCollectedMinor || 0)
  );
  const expectedBdt = Math.round(remainingMinor / 100);

  const [amountBdt, setAmountBdt] = useState(String(expectedBdt));
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const enteredMinor = Math.max(0, Math.round((Number(amountBdt) || 0) * 100));
  const hasDiscrepancy = enteredMinor !== remainingMinor;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !confirmed || enteredMinor <= 0) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/collect-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountMinor: enteredMinor,
            method: "cod",
            note: note.trim(),
            allowDiscrepancy: hasDiscrepancy,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not record payment.");
        return;
      }
      onCompleted(data as AdminOrder);
      toast.success(
        hasDiscrepancy
          ? `Payment of ${formatMoney(enteredMinor)} recorded with discrepancy flagged.`
          : `Order ${order.orderNumber} marked as Paid (${formatMoney(enteredMinor)}).`
      );
      onClose();
    } catch {
      toast.error("Network error while recording payment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-paid-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full bg-sage text-forest">
              <Banknote className="size-4.5" />
            </span>
            <div>
              <h3 id="mark-paid-title" className="text-base font-bold text-charcoal">
                Confirm COD Payment Received
              </h3>
              <p className="text-xs text-ink-muted">
                Order {order.orderNumber} · Expected payable: <strong>{formatMoney(remainingMinor)}</strong>
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" disabled={submitting} onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="paid-amount">Amount Received (BDT ৳)</Label>
            <Input
              id="paid-amount"
              type="number"
              min={1}
              step="1"
              value={amountBdt}
              onChange={(e) => setAmountBdt(e.target.value)}
              required
            />
          </div>

          {hasDiscrepancy && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="size-3.5 shrink-0" />
                Payment Discrepancy Detected
              </p>
              <p>
                Entered amount ({formatMoney(enteredMinor)}) differs from the expected payable
                balance ({formatMoney(remainingMinor)}). This discrepancy will be flagged on the
                order record instead of silently marking an underpayment as fully paid.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="paid-note">Optional Note</Label>
            <Input
              id="paid-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Received via courier payout / cash handoff"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-ivory/70 p-3 text-xs text-charcoal">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 size-4 accent-bottle"
            />
            <span>
              I confirm that DEKOY has actually received{" "}
              <strong>{formatMoney(enteredMinor)}</strong> for this order.
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            variant="admin"
            size="sm"
            disabled={!confirmed || enteredMinor <= 0}
            isLoading={submitting}
            loadingText="Confirming..."
          >
            <CheckCircle2 className="size-3.5" />
            Mark as Paid
          </LoadingButton>
        </div>
      </form>
    </div>
  );
}

/* ---------- 3. Cancel Order Confirmation Modal (Pre-Shipment) ---------- */
export function QuickCancelOrderModal({
  order,
  onClose,
  onCompleted,
}: {
  order: AdminOrder;
  onClose: () => void;
  onCompleted: (updated: AdminOrder) => void;
}) {
  const [reason, setReason] = useState(CANCEL_REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const totalUnits = (order.items || []).reduce((s, i) => s + i.quantity, 0);
  const finalReason = reason === "Other" ? customReason.trim() : customReason.trim() || reason;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !finalReason) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/quick-cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: finalReason }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not cancel order.");
        return;
      }
      onCompleted(data as AdminOrder);
      toast.success(`Order ${order.orderNumber} cancelled and reserved stock released.`);
      onClose();
    } catch {
      toast.error("Network error while cancelling order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-cancel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <XCircle className="size-5" />
            </span>
            <div>
              <h3 id="quick-cancel-title" className="text-base font-bold text-charcoal">
                Cancel Order {order.orderNumber}
              </h3>
              <p className="text-xs text-ink-muted">
                This action cannot be undone.
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" disabled={submitting} onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>

        <div className="rounded-xl border border-destructive/20 bg-destructive/[0.04] p-3.5 text-xs space-y-1 text-ink-muted">
          <p className="font-semibold text-destructive">What happens next:</p>
          <ul className="list-disc pl-4 space-y-1">
            <li>Releases <strong>{totalUnits} reserved item(s)</strong> back to available stock.</li>
            <li>Excludes this order from recognized sales revenue.</li>
            <li>Unpaid orders stay <strong>Unpaid</strong> (not marked as Refunded).</li>
          </ul>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="qc-reason">Cancellation Reason *</Label>
            <select
              id="qc-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm text-charcoal"
            >
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qc-custom">
              {reason === "Other" ? "Specify Reason *" : "Additional Note (Optional)"}
            </Label>
            <Input
              id="qc-custom"
              value={customReason}
              required={reason === "Other"}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="Add any helpful detail..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
            Keep Order
          </Button>
          <LoadingButton
            type="submit"
            variant="destructive"
            size="sm"
            disabled={!finalReason}
            isLoading={submitting}
            loadingText="Cancelling..."
          >
            Confirm Cancellation
          </LoadingButton>
        </div>
      </form>
    </div>
  );
}

/* ---------- 4. Return / Mark as Returned Modal (Physical Receipt + Per-Item Inspection) ---------- */
export function QuickReturnOrderModal({
  order,
  onClose,
  onCompleted,
}: {
  order: AdminOrder;
  onClose: () => void;
  onCompleted: (updated: AdminOrder) => void;
}) {
  const eligibleItems = (order.items || [])
    .map((item) => ({
      ...item,
      remainingQty: Math.max(0, item.quantity - (item.returnedQty ?? 0)),
    }))
    .filter((i) => i.remainingQty > 0);

  const [reason, setReason] = useState(
    order.status === "delivered" || order.status === "partially_returned"
      ? "Size or fit issue"
      : RETURN_REASONS[0]
  );
  const [note, setNote] = useState("");
  const [physicallyReceived, setPhysicallyReceived] = useState(false);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    eligibleItems.forEach((i) => {
      init[i.sku] = i.remainingQty;
    });
    return init;
  });
  const [condMap, setCondMap] = useState<Record<string, "sellable" | "damaged">>(() => {
    const init: Record<string, "sellable" | "damaged"> = {};
    eligibleItems.forEach((i) => {
      init[i.sku] = "sellable";
    });
    return init;
  });
  const [submitting, setSubmitting] = useState(false);

  const selectedItems = eligibleItems
    .filter((i) => (qtyMap[i.sku] ?? 0) > 0)
    .map((i) => ({
      sku: i.sku,
      quantity: qtyMap[i.sku] ?? 0,
      condition: condMap[i.sku] ?? "sellable",
    }));

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !physicallyReceived || selectedItems.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/quick-return`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason,
            physicallyReceived: true,
            items: selectedItems,
            note: note.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not process return.");
        return;
      }
      onCompleted(data as AdminOrder);
      const s = data.summary || {};
      toast.success(
        `Return completed — ${s.restockedUnits || 0} sellable restocked${s.damagedUnits ? `, ${s.damagedUnits} damaged excluded` : ""}.`
      );
      onClose();
    } catch {
      toast.error("Network error while processing return.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-return-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="max-h-[90svh] w-full max-w-lg overflow-y-auto space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full bg-sage text-forest">
              <RotateCcw className="size-4.5" />
            </span>
            <div>
              <h3 id="quick-return-title" className="text-base font-bold text-charcoal">
                Process Return — {order.orderNumber}
              </h3>
              <p className="text-xs text-ink-muted">
                Confirm physical receipt and inspect item condition before restocking.
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" disabled={submitting} onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="qr-reason">Return Reason</Label>
            <select
              id="qr-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm text-charcoal"
            >
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label>Returned Products &amp; Condition</Label>
            <div className="space-y-2">
              {eligibleItems.map((item) => (
                <div
                  key={item.sku}
                  className="rounded-xl border border-line bg-ivory/60 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-charcoal">{item.productName}</p>
                      <p className="text-ink-muted">
                        {item.color} · Size {item.size} · Eligible: {item.remainingQty}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-ink-muted">Qty:</span>
                      <Input
                        type="number"
                        min={0}
                        max={item.remainingQty}
                        value={qtyMap[item.sku] ?? 0}
                        onChange={(e) =>
                          setQtyMap((prev) => ({
                            ...prev,
                            [item.sku]: Math.min(
                              item.remainingQty,
                              Math.max(0, Number(e.target.value) || 0)
                            ),
                          }))
                        }
                        className="h-8 w-16 text-center"
                      />
                    </div>
                  </div>
                  {(qtyMap[item.sku] ?? 0) > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCondMap((prev) => ({ ...prev, [item.sku]: "sellable" }))
                        }
                        className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          condMap[item.sku] === "sellable"
                            ? "border-bottle bg-sage/45 font-semibold text-forest"
                            : "border-line bg-white text-ink-muted"
                        }`}
                      >
                        Sellable (Restock)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCondMap((prev) => ({ ...prev, [item.sku]: "damaged" }))
                        }
                        className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          condMap[item.sku] === "damaged"
                            ? "border-destructive bg-destructive/10 font-semibold text-destructive"
                            : "border-line bg-white text-ink-muted"
                        }`}
                      >
                        Damaged (Do Not Restock)
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qr-note">Optional Notes</Label>
            <Textarea
              id="qr-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Inspection remarks..."
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-ivory/70 p-3 text-xs text-charcoal">
            <input
              type="checkbox"
              checked={physicallyReceived}
              onChange={(e) => setPhysicallyReceived(e.target.checked)}
              className="mt-0.5 size-4 accent-bottle"
            />
            <span>
              I confirm the returned item(s) have been <strong>physically received</strong> and
              inspected. Only sellable items will be added back to inventory.
            </span>
          </label>

          <p className="text-[11px] text-ink-muted">
            Note: Processing a return does not automatically mark the order as Refunded. If payment
            was already collected, record the refund separately once returned to the customer.
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            variant="admin"
            size="sm"
            disabled={!physicallyReceived || selectedItems.length === 0}
            isLoading={submitting}
            loadingText="Processing..."
          >
            <RotateCcw className="size-3.5" />
            Complete Return
          </LoadingButton>
        </div>
      </form>
    </div>
  );
}

/* ---------- 5. Record Refund Confirmation Modal ---------- */
export function RecordRefundModal({
  order,
  onClose,
  onCompleted,
}: {
  order: AdminOrder;
  onClose: () => void;
  onCompleted: (updated: AdminOrder) => void;
}) {
  const collectedMinor =
    (order.paymentCollectedMinor ?? 0) > 0
      ? (order.paymentCollectedMinor ?? 0)
      : order.paymentStatus === "paid"
        ? order.totalMinor
        : 0;
  const maxRefundableMinor = Math.max(0, collectedMinor - (order.refundMinor ?? 0));

  const [amountBdt, setAmountBdt] = useState(String(Math.round(maxRefundableMinor / 100)));
  const [method, setMethod] = useState<"cash" | "bkash" | "nagad" | "bank" | "other">("bkash");
  const [refundDate, setRefundDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const amountMinor = Math.max(0, Math.round((Number(amountBdt) || 0) * 100));

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !confirmed || amountMinor <= 0 || amountMinor > maxRefundableMinor) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/refunds`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountMinor,
            method,
            refundDate,
            reason: reason.trim() || "Customer refund",
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not record refund.");
        return;
      }
      onCompleted(data as AdminOrder);
      toast.success(`Refund of ${formatMoney(amountMinor)} recorded.`);
      onClose();
    } catch {
      toast.error("Network error while recording refund.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-refund-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="w-full max-w-md space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <RotateCcw className="size-4.5" />
            </span>
            <div>
              <h3 id="record-refund-title" className="text-base font-bold text-charcoal">
                Record Refund — {order.orderNumber}
              </h3>
              <p className="text-xs text-ink-muted">
                Maximum refundable: <strong>{formatMoney(maxRefundableMinor)}</strong>
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" disabled={submitting} onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ref-amount">Refund Amount (BDT ৳) *</Label>
              <Input
                id="ref-amount"
                type="number"
                min={1}
                max={Math.round(maxRefundableMinor / 100)}
                value={amountBdt}
                onChange={(e) => setAmountBdt(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ref-date">Refund Date</Label>
              <Input
                id="ref-date"
                type="date"
                value={refundDate}
                onChange={(e) => setRefundDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ref-method">Refund Method</Label>
            <select
              id="ref-method"
              value={method}
              onChange={(e) =>
                setMethod(e.target.value as "cash" | "bkash" | "nagad" | "bank" | "other")
              }
              className="flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm text-charcoal"
            >
              <option value="bkash">bKash</option>
              <option value="nagad">Nagad</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ref-notes">Optional Notes</Label>
            <Input
              id="ref-notes"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Returned 1 item / Transaction ID"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-ivory/70 p-3 text-xs text-charcoal">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 size-4 accent-bottle"
            />
            <span>
              I confirm <strong>{formatMoney(amountMinor)}</strong> has been refunded to the
              customer via {method.toUpperCase()}.
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            variant="destructive"
            size="sm"
            disabled={!confirmed || amountMinor <= 0 || amountMinor > maxRefundableMinor}
            isLoading={submitting}
            loadingText="Recording..."
          >
            Record Refund
          </LoadingButton>
        </div>
      </form>
    </div>
  );
}
