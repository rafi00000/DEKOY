"use client";

import { useMemo, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Landmark,
  Printer,
  RotateCcw,
  Save,
  Search,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InvoicePreviewModal } from "@/components/admin/InvoicePreviewModal";
import {
  QuickCancelOrderModal,
  QuickReturnOrderModal,
} from "@/components/admin/OrderQuickActionModals";
import type { OrderReceiptDTO } from "@/services/commerce/types";
import type { SiteSettingsDTO } from "@/types/storefront";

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
    "items" | "paymentStatus" | "discountMinor" | "shippingMinor" | "taxMinor" | "courier"
  > {
  id: string;
  paymentStatus?: string;
  settlementStatus?: string;
  returnStatus?: string;
  reservationState?: string;
  notes?: string;
  discountCode?: string | null;
  discountMinor?: number;
  shippingMinor?: number;
  taxMinor?: number;
  refundMinor?: number;
  paymentCollectedMinor?: number;
  settledMinor?: number;
  courierDeductionsMinor?: number;
  stockRestored?: boolean;
  deliveredAt?: string | null;
  courier?: {
    provider?: string;
    consignmentId?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    shippedAt?: string | null;
    expectedDeliveryDate?: string | null;
    forwardChargeMinor?: number;
    returnChargeMinor?: number;
  };
  settlements?: Array<{
    batchReference: string;
    amountReceivedMinor: number;
    courierChargeMinor?: number;
    codServiceChargeMinor?: number;
    otherDeductionMinor?: number;
    settledAt?: string;
  }>;
  refunds?: Array<{
    amountMinor: number;
    method: string;
    reference?: string;
    reason?: string;
    refundedAt?: string;
  }>;
  items: AdminOrderItem[];
  statusHistory?: Array<{
    previousStatus?: string;
    status: string;
    paymentStatus?: string;
    settlementStatus?: string;
    note?: string;
    source?: string;
    actorEmail?: string;
    changedAt?: string;
  }>;
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ["pending", "confirmed", "cancelled"],
  confirmed: ["confirmed", "processing", "shipped", "cancelled"],
  processing: ["processing", "shipped", "cancelled"],
  shipped: ["shipped", "out_for_delivery", "delivered", "delivery_failed", "returning_to_origin"],
  out_for_delivery: ["out_for_delivery", "delivered", "delivery_failed", "returning_to_origin"],
  delivery_failed: ["delivery_failed", "out_for_delivery", "delivered", "returning_to_origin", "returned_to_origin"],
  returning_to_origin: ["returning_to_origin", "returned_to_origin"],
  returned_to_origin: ["returned_to_origin"],
  delivered: ["delivered", "partially_returned", "returned"],
  partially_returned: ["partially_returned", "returned"],
  returned: ["returned"],
  cancelled: ["cancelled"],
};

const PAGE_SIZE = 20;

function statusVariant(status: string): "default" | "sage" | "sand" | "destructive" {
  if (status === "delivered") return "default";
  if (
    status === "cancelled" ||
    status === "returned" ||
    status === "delivery_failed" ||
    status === "returned_to_origin"
  ) {
    return "destructive";
  }
  if (status === "pending" || status === "returning_to_origin") return "sand";
  return "sage";
}

function paymentVariant(status?: string): "default" | "sage" | "sand" | "destructive" {
  if (status === "paid") return "default";
  if (status === "partially_paid") return "sage";
  if (status === "refunded" || status === "partially_refunded") return "destructive";
  return "sand";
}

function settlementVariant(status?: string): "default" | "sage" | "sand" | "outline" {
  if (status === "settled") return "default";
  if (status === "partially_settled") return "sage";
  if (status === "pending") return "sand";
  return "outline";
}

export function AdminOrdersManager({
  initialOrders,
  siteSettings,
}: {
  initialOrders: AdminOrder[];
  siteSettings?: SiteSettingsDTO | null;
}) {
  const [orders, setOrders] = useState<AdminOrder[]>(initialOrders);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [settlementFilter, setSettlementFilter] = useState("all");
  const [returnFilter, setReturnFilter] = useState("all");
  const [courierFilter, setCourierFilter] = useState("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [quickAction, setQuickAction] = useState<"cancel" | "return" | null>(null);
  const [printMode, setPrintMode] = useState<{
    order: AdminOrder;
    kind: "invoice" | "packing";
  } | null>(null);
  const [drawerTab, setDrawerTab] = useState<"lifecycle" | "payment" | "courier" | "history">(
    "lifecycle"
  );

  // Lifecycle & Courier Form State
  const [editStatus, setEditStatus] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editShippingBdt, setEditShippingBdt] = useState("0");
  const [statusNote, setStatusNote] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [cancelExpenseBdt, setCancelExpenseBdt] = useState("0");
  const [failedReason, setFailedReason] = useState("Customer unavailable");

  const [courierProvider, setCourierProvider] = useState("");
  const [consignmentId, setConsignmentId] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [forwardChargeBdt, setForwardChargeBdt] = useState("0");
  const [returnChargeBdt, setReturnChargeBdt] = useState("0");

  // COD Collection Form
  const [collectBdt, setCollectBdt] = useState("");
  const [collectRef, setCollectRef] = useState("");

  // Courier Settlement Form
  const [settRef, setSettRef] = useState("");
  const [settReceivedBdt, setSettReceivedBdt] = useState("");
  const [settDeliveryChgBdt, setSettDeliveryChgBdt] = useState("0");
  const [settCodChgBdt, setSettCodChgBdt] = useState("0");

  // Refund Form
  const [refundBdt, setRefundBdt] = useState("");
  const [refundMethod, setRefundMethod] = useState<"cash" | "bkash" | "nagad" | "bank" | "other">("bkash");
  const [refundRef, setRefundRef] = useState("");
  const [refundReason, setRefundReason] = useState("");

  const [saving, setSaving] = useState(false);

  const openDetail = (order: AdminOrder) => {
    setSelected(order);
    setDrawerTab("lifecycle");
    setEditStatus(order.status);
    setEditNotes(order.notes ?? "");
    setEditShippingBdt(String(Math.round((order.shippingMinor ?? 0) / 100)));
    setStatusNote("");
    setCancelReason("");
    setCancelExpenseBdt("0");
    setFailedReason("Customer unavailable");

    setCourierProvider(order.courier?.provider ?? "");
    setConsignmentId(order.courier?.consignmentId ?? "");
    setTrackingNumber(order.courier?.trackingNumber ?? "");
    setTrackingUrl(order.courier?.trackingUrl ?? "");
    setForwardChargeBdt(String(Math.round((order.courier?.forwardChargeMinor ?? 0) / 100)));
    setReturnChargeBdt(String(Math.round((order.courier?.returnChargeMinor ?? 0) / 100)));

    const unpaid = Math.max(0, order.totalMinor - (order.paymentCollectedMinor ?? 0));
    setCollectBdt(String(Math.round(unpaid / 100)));
    setCollectRef("");

    const collectible =
      (order.paymentCollectedMinor ?? 0) > 0 ? order.paymentCollectedMinor! : order.totalMinor;
    const remSett = Math.max(
      0,
      collectible - (order.settledMinor ?? 0) - (order.courierDeductionsMinor ?? 0)
    );
    setSettRef(`SETT-${order.orderNumber}`);
    setSettReceivedBdt(String(Math.round(remSett / 100)));
    setSettDeliveryChgBdt("0");
    setSettCodChgBdt("0");

    const maxRef = Math.max(0, (order.paymentCollectedMinor ?? 0) - (order.refundMinor ?? 0));
    setRefundBdt(String(Math.round(maxRef / 100)));
    setRefundRef("");
    setRefundReason("");
  };

  const syncUpdatedOrder = (updated: AdminOrder) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    setSelected(updated);
    setEditStatus(updated.status);
  };

  const saveLifecycleOrCourier = async (
    e: React.FormEvent,
    overrideStatus?: string
  ) => {
    e.preventDefault();
    if (!selected) return;
    const targetStatus = overrideStatus ?? editStatus;

    if (
      (targetStatus === "cancelled" || targetStatus === "delivery_failed") &&
      selected.status !== targetStatus
    ) {
      const ok = window.confirm(
        `Confirm marking ${selected.orderNumber} as "${targetStatus.replace(/_/g, " ")}"?`
      );
      if (!ok) return;
    }

    setSaving(true);
    try {
      const payload = {
        status: targetStatus,
        notes: editNotes.trim(),
        shippingMinor: Math.max(0, Math.round((Number(editShippingBdt) || 0) * 100)),
        statusNote: statusNote.trim() || undefined,
        cancellationReason: targetStatus === "cancelled" ? cancelReason.trim() || undefined : undefined,
        cancellationExpenseMinor:
          targetStatus === "cancelled"
            ? Math.max(0, Math.round((Number(cancelExpenseBdt) || 0) * 100))
            : undefined,
        failedDeliveryReason:
          targetStatus === "delivery_failed" ? failedReason.trim() || undefined : undefined,
        courier: {
          provider: courierProvider.trim(),
          consignmentId: consignmentId.trim(),
          trackingNumber: trackingNumber.trim(),
          trackingUrl: trackingUrl.trim(),
          forwardChargeMinor: Math.max(0, Math.round((Number(forwardChargeBdt) || 0) * 100)),
          returnChargeMinor: Math.max(0, Math.round((Number(returnChargeBdt) || 0) * 100)),
        },
      };
      const res = await fetch(`/api/admin/orders/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not update order");
        return;
      }
      syncUpdatedOrder(data);
      setStatusNote("");
      toast.success(`Order ${data.orderNumber} updated (${data.status.replace(/_/g, " ")})`);
    } finally {
      setSaving(false);
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const amountMinor = Math.round((Number(collectBdt) || 0) * 100);
    if (amountMinor <= 0) return toast.error("Enter a valid collected amount");
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${selected.id}/collect-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountMinor,
          method: "cod",
          reference: collectRef.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.message || "Failed to record payment");
      syncUpdatedOrder(data);
      toast.success(`COD collection recorded (${data.paymentStatus})`);
    } finally {
      setSaving(false);
    }
  };

  const handleRecordSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!window.confirm(`Confirm recording courier settlement "${settRef}" for ${selected.orderNumber}?`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${selected.id}/settlements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchReference: settRef.trim(),
          amountReceivedMinor: Math.max(0, Math.round((Number(settReceivedBdt) || 0) * 100)),
          courierChargeMinor: Math.max(0, Math.round((Number(settDeliveryChgBdt) || 0) * 100)),
          codServiceChargeMinor: Math.max(0, Math.round((Number(settCodChgBdt) || 0) * 100)),
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.message || "Settlement failed");
      syncUpdatedOrder(data);
      toast.success(`Settlement recorded (${data.settlementStatus})`);
    } finally {
      setSaving(false);
    }
  };

  const handleRecordRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!window.confirm(`Confirm recording refund of ৳${refundBdt} for ${selected.orderNumber}?`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${selected.id}/refunds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountMinor: Math.max(1, Math.round((Number(refundBdt) || 0) * 100)),
          method: refundMethod,
          reference: refundRef.trim(),
          reason: refundReason.trim() || "Customer return refund",
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.message || "Refund failed");
      syncUpdatedOrder(data);
      toast.success(`Refund recorded (${data.paymentStatus})`);
    } finally {
      setSaving(false);
    }
  };

  const handleInspectRtoAllSellable = async (condition: "sellable" | "damaged") => {
    if (!selected) return;
    if (
      !window.confirm(
        `Mark all RTO items in ${selected.orderNumber} as "${condition}"?${
          condition === "sellable" ? " Sellable items will be restored to inventory." : ""
        }`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${selected.id}/inspect-rto`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: selected.items.map((i) => ({ sku: i.sku, condition })),
          note: `RTO marked ${condition}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.message || "RTO inspection failed");
      syncUpdatedOrder(data);
      toast.success(`RTO inspection completed (${condition})`);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cf = courierFilter.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (paymentFilter !== "all" && (o.paymentStatus ?? "unpaid") !== paymentFilter) return false;
      if (settlementFilter !== "all" && (o.settlementStatus ?? "not_applicable") !== settlementFilter)
        return false;
      if (returnFilter !== "all" && (o.returnStatus ?? "none") !== returnFilter) return false;
      if (cf && !(o.courier?.provider ?? "").toLowerCase().includes(cf)) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customer.fullName.toLowerCase().includes(q) ||
        o.customer.phone.toLowerCase().includes(q) ||
        o.customer.city.toLowerCase().includes(q) ||
        (o.courier?.consignmentId ?? "").toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter, paymentFilter, settlementFilter, returnFilter, courierFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageOrders = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">COD Lifecycle Management</p>
          <h1 className="section-heading text-3xl">Orders ({filtered.length})</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Independent Fulfillment, COD Payment, Courier Settlement, and Return statuses with
            atomic stock reservations.
          </p>
        </div>
        <a
          href="/api/admin/exports/csv?report=orders&preset=90d"
          className="inline-flex h-10 items-center gap-1.5 self-start rounded-full border border-line-strong bg-surface px-4 text-xs font-semibold text-charcoal hover:border-bottle hover:text-bottle sm:self-auto"
        >
          <Download className="size-3.5" />
          Export Orders CSV
        </a>
      </div>

      {/* Multi-Facet Filters */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-muted" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search Order ID, name, phone, consignment..."
            className="h-10 ps-9 text-xs"
          />
        </div>

        <select
          aria-label="Filter fulfillment status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line-strong bg-surface px-2.5 text-xs font-semibold"
        >
          <option value="all">Fulfillment: All</option>
          {Object.keys(VALID_TRANSITIONS).map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter payment status"
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line-strong bg-surface px-2.5 text-xs font-semibold"
        >
          <option value="all">Payment: All</option>
          {["unpaid", "partially_paid", "paid", "partially_refunded", "refunded"].map((p) => (
            <option key={p} value={p}>
              {p.replace(/_/g, " ")}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter settlement status"
          value={settlementFilter}
          onChange={(e) => {
            setSettlementFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line-strong bg-surface px-2.5 text-xs font-semibold"
        >
          <option value="all">Settlement: All</option>
          {["not_applicable", "pending", "partially_settled", "settled"].map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Filter return status"
            value={returnFilter}
            onChange={(e) => {
              setReturnFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 flex-1 rounded-[10px] border border-line-strong bg-surface px-2.5 text-xs font-semibold"
          >
            <option value="all">Return: All</option>
            {["none", "requested", "approved", "in_transit", "received", "under_inspection", "completed"].map(
              (r) => (
                <option key={r} value={r}>
                  {r.replace(/_/g, " ")}
                </option>
              )
            )}
          </select>
          <Input
            value={courierFilter}
            onChange={(e) => setCourierFilter(e.target.value)}
            placeholder="Courier"
            className="h-10 w-24 text-xs"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-line bg-ivory/75 text-ink-muted">
              <th className="px-4 py-3 font-semibold">Order &amp; Date</th>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Fulfillment</th>
              <th className="px-4 py-3 font-semibold">Payment</th>
              <th className="px-4 py-3 font-semibold">Settlement</th>
              <th className="px-4 py-3 font-semibold">Courier / Return</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pageOrders.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                  No orders match your filters.
                </td>
              </tr>
            ) : (
              pageOrders.map((order) => (
                <tr key={order.id} className="hover:bg-ivory/40">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openDetail(order)}
                      className="font-mono text-sm font-bold text-forest hover:text-bottle hover:underline"
                    >
                      {order.orderNumber}
                    </button>
                    <p className="text-[11px] text-ink-muted">
                      {order.createdAt
                        ? new Date(order.createdAt).toLocaleDateString("en-GB")
                        : ""}
                      {" · "}
                      {order.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-charcoal">{order.customer.fullName}</p>
                    <p className="text-[11px] text-ink-muted">
                      {order.customer.phone} · {order.customer.district || order.customer.city}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={statusVariant(order.status)}>
                      {order.status.replace(/_/g, " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={paymentVariant(order.paymentStatus)}>
                      {(order.paymentStatus ?? "unpaid").replace(/_/g, " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={settlementVariant(order.settlementStatus)}>
                      {(order.settlementStatus ?? "not_applicable").replace(/_/g, " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-[11px]">
                    <p className="font-medium text-charcoal">
                      {order.courier?.provider || "Unassigned"}
                    </p>
                    {order.returnStatus && order.returnStatus !== "none" && (
                      <Badge variant="sand" className="mt-1">
                        Ret: {order.returnStatus.replace(/_/g, " ")}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-bottle">
                    {formatMoney(order.totalMinor)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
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
                        size="icon-sm"
                        title="Print Invoice"
                        onClick={() => setPrintMode({ order, kind: "invoice" })}
                      >
                        <Printer className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        title="Print Packing Slip"
                        onClick={() => setPrintMode({ order, kind: "packing" })}
                      >
                        <ClipboardList className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>
            Page {safePage} of {totalPages} ({filtered.length} orders)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Order Lifecycle Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-charcoal/45 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-2xl flex-col bg-ivory shadow-2xl">
            <div className="flex items-center justify-between border-b border-line bg-surface px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-xl font-bold text-forest">
                    {selected.orderNumber}
                  </h2>
                  <Badge variant={statusVariant(selected.status)}>
                    {selected.status.replace(/_/g, " ")}
                  </Badge>
                  <Badge variant={paymentVariant(selected.paymentStatus)}>
                    {(selected.paymentStatus ?? "unpaid").replace(/_/g, " ")}
                  </Badge>
                </div>
                <p className="text-xs text-ink-muted">
                  {selected.customer.fullName} · {selected.customer.phone}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(() => {
                  const canQuickCancel = ["pending", "confirmed", "processing"].includes(
                    selected.status
                  );
                  const canQuickReturn = [
                    "shipped",
                    "out_for_delivery",
                    "delivery_failed",
                    "returning_to_origin",
                    "delivered",
                    "partially_returned",
                  ].includes(selected.status);
                  return (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="pill-sm"
                        disabled={!canQuickCancel}
                        title={
                          canQuickCancel
                            ? "Cancel order and automatically reverse stock, payment & related records"
                            : selected.status === "cancelled"
                              ? "Order is already cancelled"
                              : "Order already shipped/delivered — use Return instead"
                        }
                        onClick={() => setQuickAction("cancel")}
                        className="border border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-45"
                      >
                        <XCircle className="size-3.5" />
                        Cancel Order
                      </Button>
                      <Button
                        type="button"
                        variant="brand-outline"
                        size="pill-sm"
                        disabled={!canQuickReturn}
                        title={
                          canQuickReturn
                            ? "Complete return, restock/write-off inventory, refund, and deduct courier expense"
                            : selected.status === "returned" ||
                                selected.status === "returned_to_origin"
                              ? "Return already completed"
                              : selected.status === "cancelled"
                                ? "Cancelled orders cannot be returned"
                                : "Order not shipped yet — use Cancel Order instead"
                        }
                        onClick={() => setQuickAction("return")}
                      >
                        <RotateCcw className="size-3.5" />
                        Return
                      </Button>
                    </>
                  );
                })()}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => {
                    setQuickAction(null);
                    setSelected(null);
                  }}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            {/* Drawer Sub-Tabs */}
            <div className="flex gap-1 border-b border-line bg-surface px-6 py-2 text-xs">
              {(
                [
                  ["lifecycle", "Order & Status"],
                  ["courier", "Courier & RTO"],
                  ["payment", "COD, Settlement & Refund"],
                  ["history", "Timeline"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDrawerTab(k)}
                  className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                    drawerTab === k
                      ? "bg-bottle text-white"
                      : "text-ink-muted hover:bg-sage/40 hover:text-charcoal"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {drawerTab === "lifecycle" && (
                <form onSubmit={saveLifecycleOrCourier} className="space-y-4">
                  {/* Customer & Items Snapshot */}
                  <div className="rounded-2xl border border-line bg-surface p-4 text-xs space-y-2">
                    <p className="font-semibold uppercase tracking-wider text-ink-muted">
                      Delivery Details
                    </p>
                    <p className="text-sm font-semibold text-charcoal">
                      {selected.customer.fullName} · {selected.customer.phone}
                      {selected.customer.altPhone ? ` / ${selected.customer.altPhone}` : ""}
                    </p>
                    <p className="text-charcoal">
                      {selected.customer.addressLine1}
                      {selected.customer.area ? `, ${selected.customer.area}` : ""}
                      {selected.customer.district
                        ? `, ${selected.customer.district}`
                        : `, ${selected.customer.city}`}
                    </p>
                    {selected.customer.deliveryNote && (
                      <p className="rounded-lg bg-ivory px-3 py-2 text-ink-muted">
                        Note: {selected.customer.deliveryNote}
                      </p>
                    )}
                  </div>

                  {/* Items */}
                  <div className="rounded-2xl border border-line bg-surface p-4 text-xs">
                    <p className="font-semibold uppercase tracking-wider text-ink-muted mb-2">
                      Items &amp; Immutable Cost Snapshots
                    </p>
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-line text-ink-muted">
                          <th className="pb-2">Product</th>
                          <th className="pb-2 text-right">Qty</th>
                          <th className="pb-2 text-right">Sell</th>
                          <th className="pb-2 text-right">Cost</th>
                          <th className="pb-2 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {selected.items.map((item) => (
                          <tr key={item.sku}>
                            <td className="py-2">
                              <p className="font-semibold text-charcoal">{item.productName}</p>
                              <p className="text-[11px] text-ink-muted">
                                {item.sku} · {item.color} · {item.size}
                              </p>
                            </td>
                            <td className="py-2 text-right">{item.quantity}</td>
                            <td className="py-2 text-right">{formatMoney(item.unitPriceMinor)}</td>
                            <td className="py-2 text-right text-ink-muted">
                              {formatMoney(item.unitCostMinor ?? 0)}
                            </td>
                            <td className="py-2 text-right font-semibold">
                              {formatMoney(item.lineTotalMinor)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-3 flex justify-between border-t border-line pt-2 text-sm font-bold text-forest">
                      <span>Order Total (Delivery: {formatMoney(selected.shippingMinor ?? 0)})</span>
                      <span>{formatMoney(selected.totalMinor)}</span>
                    </div>
                  </div>

                  {/* Valid State Machine Transitions */}
                  <div className="rounded-2xl border border-line bg-surface p-4 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="ord-status">Fulfillment Status (Valid Transitions)</Label>
                        <select
                          id="ord-status"
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value)}
                          className="flex h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm"
                        >
                          {(VALID_TRANSITIONS[selected.status] ?? [selected.status]).map((s) => (
                            <option key={s} value={s}>
                              {s.replace(/_/g, " ")}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ord-ship">Delivery Charge (BDT ৳, pre-ship)</Label>
                        <Input
                          id="ord-ship"
                          type="number"
                          min={0}
                          disabled={!["pending", "confirmed", "processing"].includes(selected.status)}
                          value={editShippingBdt}
                          onChange={(e) => setEditShippingBdt(e.target.value)}
                        />
                      </div>
                    </div>

                    {editStatus === "cancelled" && selected.status !== "cancelled" && (
                      <div className="grid gap-3 rounded-xl border border-red-200 bg-red-50/60 p-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="can-reason">Cancellation Reason *</Label>
                          <Input
                            id="can-reason"
                            required
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Customer requested / unreachable"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="can-exp">Incurred Packaging Expense (৳)</Label>
                          <Input
                            id="can-exp"
                            type="number"
                            min={0}
                            value={cancelExpenseBdt}
                            onChange={(e) => setCancelExpenseBdt(e.target.value)}
                          />
                        </div>
                      </div>
                    )}

                    {editStatus === "delivery_failed" && selected.status !== "delivery_failed" && (
                      <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3">
                        <Label htmlFor="fail-reason">Failed Delivery Reason *</Label>
                        <select
                          id="fail-reason"
                          value={failedReason}
                          onChange={(e) => setFailedReason(e.target.value)}
                          className="flex h-10 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-xs"
                        >
                          <option value="Customer refused delivery">Customer refused delivery</option>
                          <option value="Customer unavailable">Customer unavailable</option>
                          <option value="Customer unreachable">Customer unreachable</option>
                          <option value="Incorrect delivery address">Incorrect delivery address</option>
                          <option value="Courier delivery failure">Courier delivery failure</option>
                          <option value="Other documented reason">Other documented reason</option>
                        </select>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="ord-notes">Internal Admin Notes (Private)</Label>
                      <Textarea
                        id="ord-notes"
                        rows={2}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Verification call note, packing remarks..."
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="ord-snote">Timeline Note (Optional)</Label>
                      <Input
                        id="ord-snote"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="e.g. Verified address on phone"
                      />
                    </div>

                    <Button type="submit" loading={saving} variant="brand" size="pill" className="w-full">
                      <Save className="size-4" />
                      Save Order Update
                    </Button>
                  </div>
                </form>
              )}

              {drawerTab === "courier" && (
                <div className="space-y-4">
                  <form
                    onSubmit={saveLifecycleOrCourier}
                    className="rounded-2xl border border-line bg-surface p-4 space-y-4"
                  >
                    <h3 className="text-sm font-semibold text-charcoal flex items-center gap-2">
                      <Truck className="size-4 text-bottle" />
                      Courier Assignment &amp; Shipment Tracking
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="c-prov">Courier Provider</Label>
                        <select
                          id="c-prov"
                          value={courierProvider}
                          onChange={(e) => setCourierProvider(e.target.value)}
                          className="flex h-10 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-xs"
                        >
                          <option value="">Select courier...</option>
                          <option value="Pathao">Pathao Courier</option>
                          <option value="Steadfast">Steadfast Courier</option>
                          <option value="RedX">RedX</option>
                          <option value="Own Rider">DEKOY Own Rider</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="c-cid">Consignment ID</Label>
                        <Input
                          id="c-cid"
                          value={consignmentId}
                          onChange={(e) => setConsignmentId(e.target.value)}
                          placeholder="e.g. PTH-982341"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="c-trk">Tracking Number</Label>
                        <Input
                          id="c-trk"
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="c-url">Tracking URL</Label>
                        <Input
                          id="c-url"
                          value={trackingUrl}
                          onChange={(e) => setTrackingUrl(e.target.value)}
                          placeholder="https://..."
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="c-fwd">Forward Courier Charge (৳)</Label>
                        <Input
                          id="c-fwd"
                          type="number"
                          min={0}
                          value={forwardChargeBdt}
                          onChange={(e) => setForwardChargeBdt(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="c-ret">RTO / Return Courier Charge (৳)</Label>
                        <Input
                          id="c-ret"
                          type="number"
                          min={0}
                          value={returnChargeBdt}
                          onChange={(e) => setReturnChargeBdt(e.target.value)}
                        />
                      </div>
                    </div>
                    <Button type="submit" loading={saving} variant="brand" size="pill-sm">
                      Save Courier Details
                    </Button>
                  </form>

                  {/* RTO Physical Inspection */}
                  {selected.status === "returned_to_origin" && !selected.stockRestored && (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3 text-xs">
                      <p className="font-semibold text-amber-950 flex items-center gap-1.5">
                        <RotateCcw className="size-4" />
                        RTO Parcel Received — Physical Inspection Required
                      </p>
                      <p className="text-amber-900">
                        Inventory is NOT restored until physical condition is verified.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="brand"
                          size="pill-sm"
                          disabled={saving}
                          onClick={() => handleInspectRtoAllSellable("sellable")}
                        >
                          <CheckCircle2 className="size-3.5" />
                          All Sellable — Restore Stock
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="pill-sm"
                          disabled={saving}
                          onClick={() => handleInspectRtoAllSellable("damaged")}
                        >
                          Mark Damaged (Write-off)
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {drawerTab === "payment" && (
                <div className="space-y-4">
                  {/* Live Financial Position */}
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl border border-line bg-surface p-3">
                      <p className="text-ink-muted">COD Collected</p>
                      <p className="mt-1 text-base font-bold text-bottle">
                        {formatMoney(selected.paymentCollectedMinor ?? 0)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-surface p-3">
                      <p className="text-ink-muted">Courier Settled</p>
                      <p className="mt-1 text-base font-bold text-forest">
                        {formatMoney(selected.settledMinor ?? 0)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-surface p-3">
                      <p className="text-ink-muted">Refunded</p>
                      <p className="mt-1 text-base font-bold text-destructive">
                        {formatMoney(selected.refundMinor ?? 0)}
                      </p>
                    </div>
                  </div>

                  {/* 1. COD Payment Collection */}
                  <form
                    onSubmit={handleCollectPayment}
                    className="rounded-2xl border border-line bg-surface p-4 space-y-3"
                  >
                    <h3 className="text-sm font-semibold text-charcoal flex items-center gap-2">
                      <Banknote className="size-4 text-bottle" />
                      Record COD Payment Collection
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="col-amt">Amount Collected (BDT ৳)</Label>
                        <Input
                          id="col-amt"
                          type="number"
                          min={1}
                          required
                          value={collectBdt}
                          onChange={(e) => setCollectBdt(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="col-ref">Collection Reference</Label>
                        <Input
                          id="col-ref"
                          value={collectRef}
                          onChange={(e) => setCollectRef(e.target.value)}
                          placeholder="Courier POD / Rider slip"
                        />
                      </div>
                    </div>
                    <Button type="submit" loading={saving} variant="brand" size="pill-sm">
                      Record Payment Collected
                    </Button>
                  </form>

                  {/* 2. Courier Settlement */}
                  <form
                    onSubmit={handleRecordSettlement}
                    className="rounded-2xl border border-line bg-surface p-4 space-y-3"
                  >
                    <h3 className="text-sm font-semibold text-charcoal flex items-center gap-2">
                      <Landmark className="size-4 text-bottle" />
                      Record Courier Settlement (Payout Received)
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="s-ref">Settlement Batch Ref *</Label>
                        <Input
                          id="s-ref"
                          required
                          value={settRef}
                          onChange={(e) => setSettRef(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="s-rec">Actual Cash Received (৳) *</Label>
                        <Input
                          id="s-rec"
                          type="number"
                          min={0}
                          required
                          value={settReceivedBdt}
                          onChange={(e) => setSettReceivedBdt(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="s-del">Courier Delivery Fee Deducted (৳)</Label>
                        <Input
                          id="s-del"
                          type="number"
                          min={0}
                          value={settDeliveryChgBdt}
                          onChange={(e) => setSettDeliveryChgBdt(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="s-cod">COD Service Charge Deducted (৳)</Label>
                        <Input
                          id="s-cod"
                          type="number"
                          min={0}
                          value={settCodChgBdt}
                          onChange={(e) => setSettCodChgBdt(e.target.value)}
                        />
                      </div>
                    </div>
                    <Button type="submit" loading={saving} variant="brand-outline" size="pill-sm">
                      Record Settlement
                    </Button>
                  </form>

                  {/* 3. Customer Refund (only when payment collected!) */}
                  <form
                    onSubmit={handleRecordRefund}
                    className="rounded-2xl border border-line bg-surface p-4 space-y-3"
                  >
                    <h3 className="text-sm font-semibold text-charcoal flex items-center gap-2">
                      <RotateCcw className="size-4 text-destructive" />
                      Record Verified Customer Refund
                    </h3>
                    {(selected.paymentCollectedMinor ?? 0) <= 0 ? (
                      <p className="text-xs text-ink-muted">
                        No COD payment has been collected yet — customer refund is not required for
                        unpaid orders.
                      </p>
                    ) : (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label htmlFor="r-amt">Refund Amount (৳)</Label>
                            <Input
                              id="r-amt"
                              type="number"
                              min={1}
                              required
                              value={refundBdt}
                              onChange={(e) => setRefundBdt(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="r-meth">Method</Label>
                            <select
                              id="r-meth"
                              value={refundMethod}
                              onChange={(e) =>
                                setRefundMethod(
                                  e.target.value as "cash" | "bkash" | "nagad" | "bank" | "other"
                                )
                              }
                              className="flex h-10 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-xs"
                            >
                              <option value="bkash">bKash</option>
                              <option value="nagad">Nagad</option>
                              <option value="bank">Bank Transfer</option>
                              <option value="cash">Cash</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="r-ref">Transaction Reference</Label>
                            <Input
                              id="r-ref"
                              value={refundRef}
                              onChange={(e) => setRefundRef(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="r-rsn">Reason *</Label>
                            <Input
                              id="r-rsn"
                              required
                              value={refundReason}
                              onChange={(e) => setRefundReason(e.target.value)}
                              placeholder="Returned item refund"
                            />
                          </div>
                        </div>
                        <Button type="submit" loading={saving} variant="destructive" size="pill-sm">
                          Record Refund
                        </Button>
                      </>
                    )}
                  </form>
                </div>
              )}

              {drawerTab === "history" && (
                <div className="rounded-2xl border border-line bg-surface p-4 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                    <Clock className="size-3.5" /> Complete Order Audit Timeline
                  </p>
                  <ul className="space-y-2 text-xs">
                    {[...(selected.statusHistory ?? [])].reverse().map((h, i) => (
                      <li key={i} className="rounded-xl bg-ivory p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold capitalize text-charcoal">
                            {h.status.replace(/_/g, " ")}{" "}
                            {h.paymentStatus ? `· Pay: ${h.paymentStatus.replace(/_/g, " ")}` : ""}
                            {h.settlementStatus
                              ? ` · Sett: ${h.settlementStatus.replace(/_/g, " ")}`
                              : ""}
                          </span>
                          <span className="text-[11px] text-ink-muted">
                            {h.changedAt ? new Date(h.changedAt).toLocaleString("en-GB") : ""}
                          </span>
                        </div>
                        {h.note && <p className="mt-1 text-ink-muted">{h.note}</p>}
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          By {h.actorEmail || "system"} ({h.source || "admin"})
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Guided One-Click Cancel Order Modal */}
      {selected && quickAction === "cancel" && (
        <QuickCancelOrderModal
          order={selected}
          onClose={() => setQuickAction(null)}
          onCompleted={(updated) => syncUpdatedOrder(updated)}
        />
      )}

      {/* Guided One-Click Return + Courier Expense Modal */}
      {selected && quickAction === "return" && (
        <QuickReturnOrderModal
          order={selected}
          onClose={() => setQuickAction(null)}
          onCompleted={(updated) => syncUpdatedOrder(updated)}
        />
      )}

      {/* Customer Invoice Preview Modal (Shared Print-Ready Document) */}
      {printMode && printMode.kind === "invoice" && (
        <InvoicePreviewModal
          order={printMode.order}
          siteSettings={siteSettings}
          onClose={() => setPrintMode(null)}
        />
      )}

      {/* Warehouse Packing Slip Modal */}
      {printMode && printMode.kind === "packing" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/55 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-2xl rounded-2xl border border-line bg-white p-8 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:shadow-none">
            <div className="mb-6 flex items-center justify-between border-b border-line pb-4 print:hidden">
              <span className="text-sm font-semibold text-charcoal">
                Warehouse Packing Slip
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" variant="brand" size="pill-sm" onClick={() => window.print()}>
                  <Printer className="size-3.5" />
                  Print / Save PDF
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPrintMode(null)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-6 text-charcoal">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-forest">
                    {siteSettings?.storeName || "DEKOY"}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {siteSettings?.invoiceConfig?.address || "Dhaka, Bangladesh"}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {siteSettings?.supportPhone || "01799-093453"}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-sm font-bold uppercase">PACKING SLIP</p>
                  <p className="font-mono font-bold text-bottle">{printMode.order.orderNumber}</p>
                  <p className="text-ink-muted">
                    Date:{" "}
                    {printMode.order.createdAt
                      ? new Date(printMode.order.createdAt).toLocaleDateString("en-GB", {
                          timeZone: siteSettings?.timezone || "Asia/Dhaka",
                        })
                      : new Date().toLocaleDateString("en-GB", {
                          timeZone: siteSettings?.timezone || "Asia/Dhaka",
                        })}
                  </p>
                  {printMode.order.courier?.consignmentId && (
                    <p>Consignment: {printMode.order.courier.consignmentId}</p>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-ivory p-4 text-xs">
                <p className="font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Deliver To
                </p>
                <p className="text-sm font-semibold">{printMode.order.customer.fullName}</p>
                <p>{printMode.order.customer.phone}</p>
                <p>
                  {printMode.order.customer.addressLine1}
                  {printMode.order.customer.area ? `, ${printMode.order.customer.area}` : ""}
                  {printMode.order.customer.district
                    ? `, ${printMode.order.customer.district}`
                    : `, ${printMode.order.customer.city}`}
                </p>
              </div>

              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-forest/20 text-ink-muted">
                    <th className="py-2">Item</th>
                    <th className="py-2">SKU</th>
                    <th className="py-2 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {printMode.order.items.map((item) => (
                    <tr key={item.sku}>
                      <td className="py-2.5">
                        <p className="font-semibold">{item.productName}</p>
                        <p className="text-[11px] text-ink-muted">
                          {item.color} · Size {item.size}
                        </p>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">{item.sku}</td>
                      <td className="py-2.5 text-right font-semibold">{item.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
