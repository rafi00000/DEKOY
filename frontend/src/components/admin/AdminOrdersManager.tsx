"use client";

import { useMemo, useState } from "react";
import {
  Clock,
  FileText,
  Printer,
  RotateCcw,
  Save,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { OrderReceiptDTO } from "@/services/commerce/types";

export interface AdminOrderItem {
  productId?: string;
  productSlug?: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceMinor: number;
  unitCostMinor?: number;
  allocatedDiscountMinor?: number;
  returnedQty?: number;
  restockedQty?: number;
  lineTotalMinor: number;
}

export interface AdminOrder
  extends Omit<
    OrderReceiptDTO,
    "items" | "paymentStatus" | "discountMinor" | "shippingMinor" | "taxMinor"
  > {
  id: string;
  paymentStatus?: string;
  notes?: string;
  discountCode?: string | null;
  discountMinor?: number;
  shippingMinor?: number;
  taxMinor?: number;
  refundMinor?: number;
  stockRestored?: boolean;
  deliveredAt?: string | null;
  items: AdminOrderItem[];
  statusHistory?: Array<{
    status: string;
    paymentStatus?: string;
    note?: string;
    actorEmail?: string;
    changedAt?: string;
  }>;
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"],
  confirmed: ["confirmed", "processing", "shipped", "delivered", "cancelled"],
  processing: ["processing", "shipped", "delivered", "cancelled"],
  shipped: ["shipped", "delivered", "returned", "cancelled"],
  delivered: ["delivered", "returned"],
  cancelled: ["cancelled"],
  returned: ["returned"],
};

const PAYMENT_STATUSES = [
  "unpaid",
  "paid",
  "partially_refunded",
  "refunded",
  "mock_pending",
] as const;

function statusVariant(status: string): "default" | "sage" | "sand" | "destructive" {
  if (status === "delivered") return "default";
  if (status === "cancelled" || status === "returned") return "destructive";
  if (status === "pending") return "sand";
  return "sage";
}

function paymentVariant(status?: string): "default" | "sage" | "sand" | "destructive" {
  if (status === "paid") return "default";
  if (status === "refunded" || status === "partially_refunded") return "destructive";
  return "sand";
}

export function AdminOrdersManager({
  initialOrders,
}: {
  initialOrders: AdminOrder[];
}) {
  const [orders, setOrders] = useState<AdminOrder[]>(initialOrders);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<AdminOrder | null>(null);

  // Detail modal form state
  const [editStatus, setEditStatus] = useState("");
  const [editPayment, setEditPayment] = useState("unpaid");
  const [editNotes, setEditNotes] = useState("");
  const [editShippingBdt, setEditShippingBdt] = useState("0");
  const [editRefundBdt, setEditRefundBdt] = useState("0");
  const [restockOnReturn, setRestockOnReturn] = useState(true);
  const [statusNote, setStatusNote] = useState("");
  const [saving, setSaving] = useState(false);

  const openDetail = (order: AdminOrder) => {
    setSelected(order);
    setEditStatus(order.status);
    setEditPayment(order.paymentStatus ?? "unpaid");
    setEditNotes(order.notes ?? "");
    setEditShippingBdt(String(Math.round((order.shippingMinor ?? 0) / 100)));
    setEditRefundBdt(String(Math.round((order.refundMinor ?? 0) / 100)));
    setRestockOnReturn(true);
    setStatusNote("");
  };

  const quickStatusUpdate = async (id: string, status: string) => {
    const res = await fetch(`/api/admin/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.message || "Failed to update order status");
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? data : o)));
    if (selected?.id === id) openDetail(data);
    toast.success(`Order ${data.orderNumber} updated to ${status}`);
  };

  const saveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const payload = {
        status: editStatus,
        paymentStatus: editPayment,
        notes: editNotes.trim(),
        shippingMinor: Math.max(0, Math.round((Number(editShippingBdt) || 0) * 100)),
        refundMinor: Math.max(0, Math.round((Number(editRefundBdt) || 0) * 100)),
        restockOnReturn,
        statusNote: statusNote.trim() || undefined,
      };
      const res = await fetch(`/api/admin/orders/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not save order changes");
        return;
      }
      setOrders((prev) => prev.map((o) => (o.id === selected.id ? data : o)));
      setSelected(data);
      setStatusNote("");
      toast.success(`Order ${data.orderNumber} saved`);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (paymentFilter !== "all" && (o.paymentStatus ?? "unpaid") !== paymentFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customer.fullName.toLowerCase().includes(q) ||
        o.customer.phone.toLowerCase().includes(q) ||
        o.customer.city.toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter, paymentFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Guest Fulfillment</p>
          <h1 className="section-heading text-3xl">Orders ({filtered.length})</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Separate fulfillment & payment statuses, idempotent restocking, and printable COD invoices.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order #, customer, phone, city..."
            className="ps-10"
          />
        </div>
        <select
          aria-label="Filter by fulfillment status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
        >
          <option value="all">All Fulfillment Statuses</option>
          {["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"].map(
            (s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            )
          )}
        </select>
        <select
          aria-label="Filter by payment status"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="h-11 rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
        >
          <option value="all">All Payment Statuses</option>
          {PAYMENT_STATUSES.map((p) => (
            <option key={p} value={p}>
              Payment: {p.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center text-sm text-ink-muted">
          No orders match your current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const allowed = VALID_TRANSITIONS[order.status] ?? [order.status];
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-line bg-surface p-5 space-y-3.5"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openDetail(order)}
                        className="text-base font-semibold text-charcoal hover:text-bottle hover:underline"
                      >
                        {order.orderNumber}
                      </button>
                      <Badge variant={statusVariant(order.status)}>{order.status}</Badge>
                      <Badge variant={paymentVariant(order.paymentStatus)}>
                        {order.paymentMethod?.toUpperCase() ?? "COD"} ·{" "}
                        {(order.paymentStatus ?? "unpaid").replace("_", " ")}
                      </Badge>
                      {order.discountCode && (
                        <Badge variant="sage">Coupon: {order.discountCode}</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">
                      {order.customer.fullName} · {order.customer.phone} ·{" "}
                      {order.customer.addressLine1}, {order.customer.city}
                      {order.createdAt &&
                        ` · ${new Date(order.createdAt).toLocaleDateString("en-GB")}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-bottle mr-1">
                      {formatMoney(order.totalMinor)}
                    </span>
                    <select
                      aria-label={`Status for ${order.orderNumber}`}
                      value={order.status}
                      onChange={(e) => quickStatusUpdate(order.id, e.target.value)}
                      className="h-9 rounded-full border border-line-strong bg-ivory px-3 text-xs font-semibold text-charcoal"
                    >
                      {allowed.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="brand-outline"
                      size="pill-sm"
                      onClick={() => openDetail(order)}
                    >
                      <FileText className="size-3.5" />
                      Manage
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="pill-sm"
                      onClick={() => setInvoiceOrder(order)}
                    >
                      <Printer className="size-3.5" />
                      Invoice
                    </Button>
                  </div>
                </div>

                <ul className="divide-y divide-line border-t border-line pt-2 text-xs">
                  {order.items.map((item) => (
                    <li key={item.sku} className="flex justify-between py-1.5">
                      <span className="text-charcoal">
                        {item.productName} ({item.color} · {item.size}) × {item.quantity}
                      </span>
                      <span className="font-semibold text-charcoal">
                        {formatMoney(item.lineTotalMinor)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Order Detail & Workflow Drawer/Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-charcoal/45 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-2xl flex-col bg-ivory shadow-2xl">
            <div className="flex items-center justify-between border-b border-line bg-surface px-6 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-bottle">
                  Order Workflow
                </p>
                <h2 className="text-xl font-semibold text-charcoal">{selected.orderNumber}</h2>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill-sm"
                  onClick={() => setInvoiceOrder(selected)}
                >
                  <Printer className="size-3.5" />
                  Print Invoice
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setSelected(null)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            <form onSubmit={saveDetail} className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Customer Info */}
              <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
                  Guest Delivery Details
                </p>
                <p className="font-semibold text-charcoal">{selected.customer.fullName}</p>
                <p className="text-ink-muted">{selected.customer.phone}</p>
                <p className="text-charcoal mt-1">
                  {selected.customer.addressLine1}, {selected.customer.city}
                </p>
                {selected.customer.deliveryNote && (
                  <p className="mt-2 rounded-lg bg-ivory px-3 py-2 text-xs text-ink-muted">
                    Delivery Note: {selected.customer.deliveryNote}
                  </p>
                )}
              </div>

              {/* Historical Snapshot Items + Unit Economics */}
              <div className="rounded-2xl border border-line bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-3">
                  Items & Immutable Historical Cost Snapshot
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-ink-muted">
                        <th className="pb-2">Product</th>
                        <th className="pb-2 text-right">Qty</th>
                        <th className="pb-2 text-right">Sell</th>
                        <th className="pb-2 text-right">Cost</th>
                        <th className="pb-2 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {selected.items.map((item) => (
                        <tr key={item.sku}>
                          <td className="py-2.5 pr-2">
                            <p className="font-semibold text-charcoal">{item.productName}</p>
                            <p className="text-[11px] text-ink-muted">
                              {item.sku} · {item.color} · {item.size}
                            </p>
                          </td>
                          <td className="py-2.5 text-right">{item.quantity}</td>
                          <td className="py-2.5 text-right">{formatMoney(item.unitPriceMinor)}</td>
                          <td className="py-2.5 text-right text-ink-muted">
                            {formatMoney(item.unitCostMinor ?? 0)}
                          </td>
                          <td className="py-2.5 text-right font-semibold">
                            {formatMoney(item.lineTotalMinor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Subtotal</span>
                    <span>{formatMoney(selected.subtotalMinor)}</span>
                  </div>
                  {(selected.discountMinor ?? 0) > 0 && (
                    <div className="flex justify-between text-bottle">
                      <span>Discount {selected.discountCode ? `(${selected.discountCode})` : ""}</span>
                      <span>-{formatMoney(selected.discountMinor ?? 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Delivery Charge</span>
                    <span>{formatMoney(selected.shippingMinor ?? 0)}</span>
                  </div>
                  {(selected.refundMinor ?? 0) > 0 && (
                    <div className="flex justify-between text-destructive">
                      <span>Refunded</span>
                      <span>-{formatMoney(selected.refundMinor ?? 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold text-charcoal">
                    <span>Order Total</span>
                    <span className="text-bottle">{formatMoney(selected.totalMinor)}</span>
                  </div>
                </div>
              </div>

              {/* Status & Payment Controls */}
              <div className="rounded-2xl border border-line bg-surface p-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ord-status">Fulfillment Status</Label>
                    <select
                      id="ord-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                    >
                      {(VALID_TRANSITIONS[selected.status] ?? [selected.status]).map((s) => (
                        <option key={s} value={s}>
                          {s.charAt(0).toUpperCase() + s.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ord-pay">Payment Status (Separate)</Label>
                    <select
                      id="ord-pay"
                      value={editPayment}
                      onChange={(e) => setEditPayment(e.target.value)}
                      className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                    >
                      {PAYMENT_STATUSES.map((p) => (
                        <option key={p} value={p}>
                          {p.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ord-ship">Delivery Charge (BDT ৳)</Label>
                    <Input
                      id="ord-ship"
                      type="number"
                      min={0}
                      value={editShippingBdt}
                      onChange={(e) => setEditShippingBdt(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ord-ref">Refund Amount (BDT ৳)</Label>
                    <Input
                      id="ord-ref"
                      type="number"
                      min={0}
                      value={editRefundBdt}
                      onChange={(e) => setEditRefundBdt(e.target.value)}
                    />
                  </div>
                </div>

                {editStatus === "returned" && selected.status !== "returned" && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <input
                      type="checkbox"
                      checked={restockOnReturn}
                      onChange={(e) => setRestockOnReturn(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="flex items-center gap-1">
                        <RotateCcw className="size-3.5" /> Restock returned items into sellable inventory
                      </strong>
                      Uncheck if items arrived damaged (will log damaged inventory instead of restocking).
                    </span>
                  </label>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="ord-notes">Internal Admin Notes</Label>
                  <Textarea
                    id="ord-notes"
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Courier tracking ID, call confirmation note..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ord-snote">Status History Note (Optional)</Label>
                  <Input
                    id="ord-snote"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="e.g. Dispatched via Steadfast #12345"
                  />
                </div>

                <Button type="submit" disabled={saving} variant="brand" size="pill" className="w-full">
                  <Save className="size-4" />
                  {saving ? "Saving..." : "Update Order"}
                </Button>
              </div>

              {/* Status History Timeline */}
              {selected.statusHistory && selected.statusHistory.length > 0 && (
                <div className="rounded-2xl border border-line bg-surface p-4 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                    <Clock className="size-3.5" /> Status History
                  </p>
                  <ul className="space-y-2 text-xs">
                    {[...selected.statusHistory].reverse().map((h, i) => (
                      <li key={i} className="rounded-xl bg-ivory p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold capitalize text-charcoal">
                            {h.status} {h.paymentStatus ? `(${h.paymentStatus})` : ""}
                          </span>
                          <span className="text-[11px] text-ink-muted">
                            {h.changedAt ? new Date(h.changedAt).toLocaleString("en-GB") : ""}
                          </span>
                        </div>
                        {h.note && <p className="mt-0.5 text-ink-muted">{h.note}</p>}
                        {h.actorEmail && (
                          <p className="mt-0.5 text-[11px] text-ink-muted">By {h.actorEmail}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/55 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-2xl rounded-2xl border border-line bg-white p-8 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:shadow-none">
            <div className="mb-6 flex items-center justify-between border-b border-line pb-4 print:hidden">
              <span className="text-sm font-semibold text-charcoal">Invoice Preview</span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="brand"
                  size="pill-sm"
                  onClick={() => window.print()}
                >
                  <Printer className="size-3.5" />
                  Print / Save PDF
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setInvoiceOrder(null)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-6 text-charcoal">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-forest">DEKOY</h2>
                  <p className="text-xs text-ink-muted">Dhaka, Bangladesh · dekoybd.com</p>
                  <p className="text-xs text-ink-muted">01799-093453 · dekoybd@gmail.com</p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-sm font-bold">INVOICE</p>
                  <p className="font-semibold text-bottle">{invoiceOrder.orderNumber}</p>
                  <p className="text-ink-muted">
                    Date:{" "}
                    {invoiceOrder.createdAt
                      ? new Date(invoiceOrder.createdAt).toLocaleDateString("en-GB")
                      : new Date().toLocaleDateString("en-GB")}
                  </p>
                  <p className="capitalize">
                    Payment: {invoiceOrder.paymentMethod ?? "COD"} (
                    {(invoiceOrder.paymentStatus ?? "unpaid").replace("_", " ")})
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-ivory p-4 text-xs">
                <p className="font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Bill & Ship To
                </p>
                <p className="text-sm font-semibold">{invoiceOrder.customer.fullName}</p>
                <p>{invoiceOrder.customer.phone}</p>
                <p>
                  {invoiceOrder.customer.addressLine1}, {invoiceOrder.customer.city}
                </p>
              </div>

              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-forest/20 text-ink-muted">
                    <th className="py-2">Item</th>
                    <th className="py-2">SKU</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Unit Price</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {invoiceOrder.items.map((item) => (
                    <tr key={item.sku}>
                      <td className="py-2.5">
                        <p className="font-semibold">{item.productName}</p>
                        <p className="text-[11px] text-ink-muted">
                          {item.color} · Size {item.size}
                        </p>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">{item.sku}</td>
                      <td className="py-2.5 text-right">{item.quantity}</td>
                      <td className="py-2.5 text-right">{formatMoney(item.unitPriceMinor)}</td>
                      <td className="py-2.5 text-right font-semibold">
                        {formatMoney(item.lineTotalMinor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="ml-auto max-w-xs space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Subtotal</span>
                  <span>{formatMoney(invoiceOrder.subtotalMinor)}</span>
                </div>
                {(invoiceOrder.discountMinor ?? 0) > 0 && (
                  <div className="flex justify-between text-bottle">
                    <span>Discount</span>
                    <span>-{formatMoney(invoiceOrder.discountMinor ?? 0)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-ink-muted">Delivery</span>
                  <span>{formatMoney(invoiceOrder.shippingMinor ?? 0)}</span>
                </div>
                <div className="flex justify-between border-t border-charcoal/20 pt-2 text-base font-bold text-forest">
                  <span>Total Payable</span>
                  <span>{formatMoney(invoiceOrder.totalMinor)}</span>
                </div>
              </div>

              <p className="border-t border-line pt-4 text-center text-[11px] text-ink-muted">
                Thank you for choosing DEKOY. 7-day easy size exchange on unworn items with original tags.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
