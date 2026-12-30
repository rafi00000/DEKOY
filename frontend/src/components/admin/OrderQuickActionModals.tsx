"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/money";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";

const CANCEL_REASONS = [
  "Customer requested cancellation",
  "Customer unreachable / could not verify",
  "Duplicate order",
  "Out of stock",
  "Incorrect address",
];

const RETURN_REASONS = [
  "Customer refused delivery (RTO)",
  "Customer unavailable / unreachable (RTO)",
  "Size or fit issue",
  "Customer changed mind",
  "Damaged or defective item",
  "Wrong item delivered",
];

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
  const [expenseBdt, setExpenseBdt] = useState("0");
  const [refundMethod, setRefundMethod] = useState<
    "cash" | "bkash" | "nagad" | "rocket" | "bank_transfer" | "other"
  >("cash");
  const [submitting, setSubmitting] = useState(false);

  const netPaidMinor = Math.max(
    0,
    (order.paymentCollectedMinor ?? 0) - (order.refundMinor ?? 0)
  );
  const totalUnits = (order.items || []).reduce((s, i) => s + i.quantity, 0);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const finalReason = customReason.trim() || reason;
      const incurredExpenseMinor = Math.max(
        0,
        Math.round((Number(expenseBdt) || 0) * 100)
      );
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/quick-cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: finalReason,
            incurredExpenseMinor,
            refundMethod,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not cancel order");
        return;
      }
      onCompleted(data as AdminOrder);
      toast.success(
        `Order ${order.orderNumber} cancelled — stock released and all related records reversed.`
      );
      onClose();
    } catch {
      toast.error("Network error while cancelling order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-cancel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-2xl space-y-5"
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
                Automatically reverses stock, payments, settlements, and premature courier entries.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={submitting}
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>

        {/* Automatic Actions Summary */}
        <div className="rounded-xl border border-destructive/20 bg-destructive/[0.04] p-3.5 text-xs space-y-1.5 text-charcoal">
          <p className="font-semibold text-destructive flex items-center gap-1.5">
            <AlertTriangle className="size-3.5" />
            What will happen automatically:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-ink-muted">
            <li>
              Release <strong>{totalUnits} reserved item(s)</strong> back to sellable inventory.
            </li>
            {netPaidMinor > 0 ? (
              <li>
                Automatically refund <strong>{formatMoney(netPaidMinor)}</strong> collected payment
                and mark payment as <strong>Refunded</strong>.
              </li>
            ) : (
              <li>Keep payment as Unpaid and exclude this order from Sales Revenue.</li>
            )}
            <li>Clear any settlement state and reverse premature auto-logged courier expenses.</li>
          </ul>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="qc-reason">Cancellation Reason</Label>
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
            <Label htmlFor="qc-note">Additional Note (Optional)</Label>
            <Input
              id="qc-note"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="e.g. Customer asked to cancel over phone"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qc-exp">Packaging Cost Already Spent (৳)</Label>
              <Input
                id="qc-exp"
                type="number"
                min="0"
                value={expenseBdt}
                onChange={(e) => setExpenseBdt(e.target.value)}
              />
              <p className="text-[11px] text-ink-muted">Leave 0 if nothing was spent.</p>
            </div>

            {netPaidMinor > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="qc-ref-method">Refund Method ({formatMoney(netPaidMinor)})</Label>
                <select
                  id="qc-ref-method"
                  value={refundMethod}
                  onChange={(e) =>
                    setRefundMethod(
                      e.target.value as
                        | "cash"
                        | "bkash"
                        | "nagad"
                        | "rocket"
                        | "bank_transfer"
                        | "other"
                    )
                  }
                  className="flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm text-charcoal"
                >
                  <option value="cash">Cash</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            size="pill-sm"
            disabled={submitting}
            onClick={onClose}
          >
            Back
          </Button>
          <Button
            type="submit"
            size="pill-sm"
            disabled={submitting}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <XCircle className="size-3.5" />
            )}
            {submitting ? "Cancelling..." : "Confirm Cancel Order"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function QuickReturnOrderModal({
  order,
  onClose,
  onCompleted,
}: {
  order: AdminOrder;
  onClose: () => void;
  onCompleted: (updated: AdminOrder) => void;
}) {
  const isPostDelivery =
    order.status === "delivered" || order.status === "partially_returned";
  const netPaidMinor = Math.max(
    0,
    (order.paymentCollectedMinor ?? 0) - (order.refundMinor ?? 0)
  );

  const [reason, setReason] = useState(
    isPostDelivery ? "Size or fit issue" : "Customer refused delivery (RTO)"
  );
  const [customReason, setCustomReason] = useState("");
  const [condition, setCondition] = useState<"good" | "damaged">("good");
  const [forwardBdt, setForwardBdt] = useState(
    String(Math.round((order.courier?.forwardChargeMinor ?? 0) / 100))
  );
  const [returnBdt, setReturnBdt] = useState(
    String(Math.round((order.courier?.returnChargeMinor ?? 0) / 100))
  );
  const [refundBdt, setRefundBdt] = useState(
    String(Math.round(netPaidMinor / 100))
  );
  const [refundMethod, setRefundMethod] = useState<
    "cash" | "bkash" | "nagad" | "rocket" | "bank_transfer" | "other"
  >("bkash");
  const [submitting, setSubmitting] = useState(false);

  const totalCourierBdt = (Number(forwardBdt) || 0) + (Number(returnBdt) || 0);
  const remainingUnits = (order.items || []).reduce(
    (s, i) => s + Math.max(0, i.quantity - (i.returnedQty ?? 0)),
    0
  );

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const finalReason = customReason.trim() || reason;
      const forwardCourierChargeMinor = Math.max(
        0,
        Math.round((Number(forwardBdt) || 0) * 100)
      );
      const returnCourierChargeMinor = Math.max(
        0,
        Math.round((Number(returnBdt) || 0) * 100)
      );
      const refundAmountMinor =
        netPaidMinor > 0
          ? Math.max(0, Math.round((Number(refundBdt) || 0) * 100))
          : 0;

      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}/quick-return`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: finalReason,
            condition,
            forwardCourierChargeMinor,
            returnCourierChargeMinor,
            refundAmountMinor,
            refundMethod,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not process return");
        return;
      }
      onCompleted(data as AdminOrder);
      toast.success(
        `Return completed for ${order.orderNumber}${
          totalCourierBdt > 0
            ? ` — ৳${totalCourierBdt} courier expense recorded automatically.`
            : "."
        }`
      );
      onClose();
    } catch {
      toast.error("Network error while completing return.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-charcoal/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-return-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full bg-bottle/10 text-bottle">
              <RotateCcw className="size-5" />
            </span>
            <div>
              <h3 id="quick-return-title" className="text-base font-bold text-charcoal">
                Complete Return — {order.orderNumber}
              </h3>
              <p className="text-xs text-ink-muted">
                Handles stock {condition === "good" ? "restock" : "write-off"}, return record,
                courier expense deduction, and refund in one step.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={submitting}
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-4">
          {/* Reason */}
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
            <Input
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="Optional extra note..."
              className="mt-1.5"
            />
          </div>

          {/* Item Condition */}
          <div className="space-y-1.5">
            <Label>Returned Item Condition ({remainingUnits} unit(s))</Label>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCondition("good")}
                className={`rounded-xl border p-3 text-left transition ${
                  condition === "good"
                    ? "border-bottle bg-sage/35 ring-1 ring-bottle/25"
                    : "border-line-strong bg-ivory/60 hover:border-bottle"
                }`}
              >
                <p className="text-xs font-bold text-charcoal">Good / Sellable</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Restore {remainingUnits} unit(s) back to available inventory.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setCondition("damaged")}
                className={`rounded-xl border p-3 text-left transition ${
                  condition === "damaged"
                    ? "border-destructive bg-destructive/[0.06] ring-1 ring-destructive/20"
                    : "border-line-strong bg-ivory/60 hover:border-destructive/60"
                }`}
              >
                <p className="text-xs font-bold text-charcoal">Damaged / Non-Sellable</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Do not restock. Log damaged inventory write-off.
                </p>
              </button>
            </div>
          </div>

          {/* Courier Expense Deduction */}
          <div className="rounded-xl border border-line bg-ivory/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-charcoal">
                Courier Charge (Auto-Deducted as Business Expense)
              </p>
              <span className="text-xs font-bold text-bottle">
                Total: ৳{totalCourierBdt}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="qr-fwd" className="text-xs">
                  Forward Courier Charge (৳)
                </Label>
                <Input
                  id="qr-fwd"
                  type="number"
                  min="0"
                  value={forwardBdt}
                  onChange={(e) => setForwardBdt(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qr-rto" className="text-xs">
                  Return / RTO Courier Charge (৳)
                </Label>
                <Input
                  id="qr-rto"
                  type="number"
                  min="0"
                  value={returnBdt}
                  onChange={(e) => setReturnBdt(e.target.value)}
                />
              </div>
            </div>
            <p className="text-[11px] text-ink-muted">
              Automatically logged under <strong>Finance → Expenses (Courier &amp; Delivery)</strong>{" "}
              with zero duplicate entries.
            </p>
          </div>

          {/* Refund handling */}
          {netPaidMinor > 0 ? (
            <div className="rounded-xl border border-line bg-white p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-charcoal">
                Customer Refund (Collected: {formatMoney(netPaidMinor)})
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="qr-ref-amt" className="text-xs">
                    Refund Amount (৳)
                  </Label>
                  <Input
                    id="qr-ref-amt"
                    type="number"
                    min="0"
                    max={Math.round(netPaidMinor / 100)}
                    value={refundBdt}
                    onChange={(e) => setRefundBdt(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="qr-ref-method" className="text-xs">
                    Refund Method
                  </Label>
                  <select
                    id="qr-ref-method"
                    value={refundMethod}
                    onChange={(e) =>
                      setRefundMethod(
                        e.target.value as
                          | "cash"
                          | "bkash"
                          | "nagad"
                          | "rocket"
                          | "bank_transfer"
                          | "other"
                      )
                    }
                    className="flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 text-sm text-charcoal"
                  >
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="cash">Cash</option>
                    <option value="rocket">Rocket</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-bottle/20 bg-sage/25 px-3.5 py-2.5 text-xs text-forest">
              <CheckCircle2 className="size-4 shrink-0 text-bottle" />
              <span>Unpaid COD order — no customer refund needed.</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            size="pill-sm"
            disabled={submitting}
            onClick={onClose}
          >
            Back
          </Button>
          <Button
            type="submit"
            variant="brand"
            size="pill-sm"
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RotateCcw className="size-3.5" />
            )}
            {submitting ? "Processing Return..." : "Complete Return"}
          </Button>
        </div>
      </form>
    </div>
  );
}
