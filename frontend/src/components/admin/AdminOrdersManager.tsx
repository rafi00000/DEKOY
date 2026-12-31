"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  MapPin,
  Package,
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
import { LoadingButton } from "@/components/motion/LoadingButton";
import { InvoicePreviewModal } from "@/components/admin/InvoicePreviewModal";
import {
  MarkAsPaidModal,
  QuickCancelOrderModal,
  QuickReturnOrderModal,
  RecordRefundModal,
  ShipOrderModal,
} from "@/components/admin/OrderQuickActionModals";
import { cn } from "@/lib/utils";
import type { OrderReceiptDTO } from "@/services/commerce/types";
import type { SiteSettingsDTO } from "@/types/storefront";

export interface AdminOrderItem {
  productId?: string;
  productSlug?: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  image?: string;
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
  deliveryZoneName?: string;
  deliveryEstimatedDays?: string;
  notes?: string;
  discountCode?: string | null;
  discountMinor?: number;
  shippingMinor?: number;
  taxMinor?: number;
  refundMinor?: number;
  paymentCollectedMinor?: number;
  /** Legacy historical fields preserved read-only on old DB records */
  settledMinor?: number;
  courierDeductionsMinor?: number;
  settlements?: Array<{
    batchReference: string;
    amountReceivedMinor: number;
  }>;
  paymentDiscrepancy?: {
    expectedMinor?: number;
    receivedMinor?: number;
    note?: string;
    flaggedAt?: string | null;
    flaggedBy?: string;
  };
  stockRestored?: boolean;
  deliveredAt?: string | null;
  courier?: {
    provider?: string;
    consignmentId?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    shippedAt?: string | null;
    expectedDeliveryDate?: string | null;
  };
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
    note?: string;
    source?: string;
    actorEmail?: string;
    changedAt?: string;
  }>;
}

type SimplifiedStatusBucket =
  | "pending"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";

const FLOW_STEPS: Array<{ key: SimplifiedStatusBucket; label: string }> = [
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

const PAGE_SIZE = 20;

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

function normalizeBucket(status: string): SimplifiedStatusBucket {
  if (status === "processing" || status === "packed") return "packed";
  if (status === "out_for_delivery" || status === "shipped" || status === "delivery_failed") {
    return "shipped";
  }
  if (
    status === "returned" ||
    status === "partially_returned" ||
    status === "returned_to_origin" ||
    status === "returning_to_origin"
  ) {
    return "returned";
  }
  if (status === "confirmed") return "confirmed";
  if (status === "delivered") return "delivered";
  if (status === "cancelled") return "cancelled";
  return "pending";
}

function formatOrderStatusLabel(status: string): string {
  const map: Record<string, string> = {
    pending: "Pending",
    confirmed: "Confirmed",
    packed: "Packed",
    processing: "Packed",
    shipped: "Shipped",
    out_for_delivery: "Shipped",
    delivery_failed: "Delivery Failed",
    delivered: "Delivered",
    cancelled: "Cancelled",
    partially_returned: "Partially Returned",
    returned: "Returned",
    returning_to_origin: "Returning",
    returned_to_origin: "Returned",
  };
  return map[status] ?? status.replace(/_/g, " ");
}

function formatPaymentStatusLabel(status?: string): string {
  const map: Record<string, string> = {
    unpaid: "Unpaid",
    mock_pending: "Unpaid",
    partially_paid: "Partially Paid",
    paid: "Paid",
    partially_refunded: "Partially Refunded",
    refunded: "Refunded",
  };
  return map[status || "unpaid"] ?? "Unpaid";
}

function statusVariant(status: string): "default" | "sage" | "sand" | "destructive" {
  const b = normalizeBucket(status);
  if (b === "delivered") return "default";
  if (b === "cancelled" || b === "returned") return "destructive";
  if (b === "pending") return "sand";
  return "sage";
}

function paymentVariant(status?: string): "default" | "sage" | "sand" | "destructive" {
  if (status === "paid") return "default";
  if (status === "partially_paid") return "sage";
  if (status === "refunded" || status === "partially_refunded") return "destructive";
  return "sand";
}

function formatDhakaDateTime(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Dhaka",
    });
  } catch {
    return iso;
  }
}

function formatDhakaDate(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    });
  } catch {
    return iso;
  }
}

export function AdminOrdersManager({
  initialOrders,
  siteSettings,
  initialSelected,
  scope,
}: {
  initialOrders: AdminOrder[];
  siteSettings?: SiteSettingsDTO | null;
  initialSelected?: AdminOrder | null;
  scope?: { label: string; page: number; total: number; totalPages: number; query: string };
}) {
  const [orders, setOrders] = useState<AdminOrder[]>(initialOrders);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<"all" | "today" | "15d" | "30d" | "90d" | "custom">("all");
  const [referenceNow] = useState(() => Date.now());
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<AdminOrder | null>(initialSelected ?? null);
  const [invoiceOrder, setInvoiceOrder] = useState<AdminOrder | null>(null);
  const [activeModal, setActiveModal] = useState<
    "ship" | "paid" | "cancel" | "return" | "refund" | null
  >(null);

  // Inline editable drawer fields (notes & optional courier info)
  const [editNotes, setEditNotes] = useState(initialSelected?.notes ?? "");
  const [courierProvider, setCourierProvider] = useState(initialSelected?.courier?.provider ?? "");
  const [courierTracking, setCourierTracking] = useState(initialSelected?.courier?.trackingNumber || initialSelected?.courier?.consignmentId || "");
  const [courierUrl, setCourierUrl] = useState(initialSelected?.courier?.trackingUrl ?? "");
  const [savingAction, setSavingAction] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  const syncUpdatedOrder = (updated: AdminOrder) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    setSelected(updated);
    setEditNotes(updated.notes ?? "");
    setCourierProvider(updated.courier?.provider ?? "");
    setCourierTracking(
      updated.courier?.trackingNumber || updated.courier?.consignmentId || ""
    );
    setCourierUrl(updated.courier?.trackingUrl ?? "");
  };

  const openDetail = (order: AdminOrder) => {
    setSelected(order);
    setEditNotes(order.notes ?? "");
    setCourierProvider(order.courier?.provider ?? "");
    setCourierTracking(order.courier?.trackingNumber || order.courier?.consignmentId || "");
    setCourierUrl(order.courier?.trackingUrl ?? "");
  };

  // Compact summary counts calculated directly from orders
  const summaryCounts = useMemo(() => {
    const c = {
      total: orders.length,
      pending: 0,
      confirmed: 0,
      packed: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
      returned: 0,
    };
    for (const o of orders) {
      const b = normalizeBucket(o.status);
      c[b] += 1;
    }
    return c;
  }, [orders]);

  // Filtered & paginated orders
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = referenceNow;
    const msPerDay = 86_400_000;

    return orders.filter((o) => {
      if (statusFilter !== "all" && normalizeBucket(o.status) !== statusFilter) {
        return false;
      }
      if (paymentFilter !== "all") {
        const pay = o.paymentStatus === "mock_pending" ? "unpaid" : o.paymentStatus || "unpaid";
        if (pay !== paymentFilter) return false;
      }
      if (dateRange !== "all" && o.createdAt) {
        const createdMs = new Date(o.createdAt).getTime();
        if (dateRange === "today") {
          const todayStr = new Date(now).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
          const orderStr = new Date(o.createdAt).toLocaleDateString("en-CA", {
            timeZone: "Asia/Dhaka",
          });
          if (orderStr !== todayStr) return false;
        } else if (dateRange === "15d" && now - createdMs > 15 * msPerDay) {
          return false;
        } else if (dateRange === "30d" && now - createdMs > 30 * msPerDay) {
          return false;
        } else if (dateRange === "90d" && now - createdMs > 90 * msPerDay) {
          return false;
        } else if (dateRange === "custom") {
          const orderStr = new Date(o.createdAt).toLocaleDateString("en-CA", {
            timeZone: "Asia/Dhaka",
          });
          if (customFrom && orderStr < customFrom) return false;
          if (customTo && orderStr > customTo) return false;
        }
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        (o.customer?.fullName ?? "").toLowerCase().includes(q) ||
        (o.customer?.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter, paymentFilter, dateRange, customFrom, customTo, referenceNow]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Direct status advancement (Pending -> Confirmed -> Packed, Shipped -> Delivered)
  const advanceStatus = async (
    order: AdminOrder,
    nextStatus: "confirmed" | "packed" | "delivered",
    successMsg: string
  ) => {
    if (savingAction) return;
    setSavingAction(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          statusNote: successMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not update order status.");
        return;
      }
      syncUpdatedOrder(data as AdminOrder);
      toast.success(successMsg);
    } catch {
      toast.error("Network error while updating order.");
    } finally {
      setSavingAction(false);
    }
  };

  const saveNotesAndCourier = async () => {
    if (!selected || savingMeta) return;
    setSavingMeta(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: editNotes,
          courier: {
            provider: courierProvider.trim(),
            consignmentId: courierTracking.trim(),
            trackingNumber: courierTracking.trim(),
            trackingUrl: courierUrl.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not save order details.");
        return;
      }
      syncUpdatedOrder(data as AdminOrder);
      toast.success("Order details saved.");
    } catch {
      toast.error("Network error while saving.");
    } finally {
      setSavingMeta(false);
    }
  };

  const summaryCards: Array<{
    key: string;
    label: string;
    count: number;
    tone?: string;
  }> = [
    { key: "all", label: "Total Orders", count: summaryCounts.total },
    { key: "pending", label: "Pending", count: summaryCounts.pending },
    { key: "confirmed", label: "Confirmed", count: summaryCounts.confirmed },
    { key: "packed", label: "Packed", count: summaryCounts.packed },
    { key: "shipped", label: "Shipped", count: summaryCounts.shipped },
    { key: "delivered", label: "Delivered", count: summaryCounts.delivered },
    { key: "cancelled", label: "Cancelled", count: summaryCounts.cancelled },
    { key: "returned", label: "Returned", count: summaryCounts.returned },
  ];

  // Helper flags for selected drawer
  const selectedBucket = selected ? normalizeBucket(selected.status) : "pending";
  const selectedPayStatus =
    selected?.paymentStatus === "mock_pending"
      ? "unpaid"
      : selected?.paymentStatus || "unpaid";
  const canCancelSelected = Boolean(
    selected &&
      (selected.status === "pending" ||
        selected.status === "confirmed" ||
        selected.status === "packed" ||
        selected.status === "processing")
  );
  const canReturnSelected = Boolean(
    selected &&
      !canCancelSelected &&
      selected.status !== "cancelled" &&
      selected.status !== "returned" &&
      selected.status !== "returned_to_origin" &&
      (selected.items || []).some((i) => i.quantity - (i.returnedQty ?? 0) > 0)
  );
  const selectedCollectedMinor = selected
    ? (selected.paymentCollectedMinor ?? 0) > 0
      ? (selected.paymentCollectedMinor ?? 0)
      : selectedPayStatus === "paid"
        ? selected.totalMinor
        : 0
    : 0;
  const selectedRefundableMinor = selected
    ? Math.max(0, selectedCollectedMinor - (selected.refundMinor ?? 0))
    : 0;

  const activeStepIdx = FLOW_STEPS.findIndex((s) => s.key === selectedBucket);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1">Orders</p>
          <h1 className="section-heading text-3xl sm:text-4xl">
            Orders ({scope?.total ?? filtered.length})
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {scope?.label ?? "Manage, track, and update customer orders."}
          </p>
          {scope && <Link href="/admin/orders" className="inline-flex min-h-11 items-center text-sm font-semibold text-bottle hover:underline">Clear dashboard filter</Link>}
        </div>

        <a
          href="/api/admin/exports/csv?type=orders&preset=all"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-surface px-4 text-xs font-semibold text-charcoal transition-colors hover:border-bottle hover:bg-sage/35"
        >
          <Download className="size-4" />
          Export CSV
        </a>
      </div>

      {!scope && <>
      {/* Compact Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
        {summaryCards.map((card) => {
          const active = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setStatusFilter(card.key);
                setPage(1);
              }}
              className={cn(
                "rounded-xl border p-3 text-left transition-all duration-[150ms]",
                active
                  ? "border-bottle bg-sage/45 ring-1 ring-bottle/25"
                  : "border-line bg-surface hover:border-line-strong"
              )}
            >
              <p className="text-[11px] font-medium text-ink-muted">{card.label}</p>
              <p className="mt-1 text-xl font-bold tracking-tight text-charcoal tabular-nums">
                {card.count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Simple Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Order ID, customer name, or phone..."
            className="h-10 pl-10"
          />
        </div>

        <select
          aria-label="Filter by order status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
        >
          <option value="all">Order Status: All</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="packed">Packed</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
          <option value="returned">Returned</option>
        </select>

        <select
          aria-label="Filter by payment status"
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
        >
          <option value="all">Payment: All</option>
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid</option>
          <option value="partially_refunded">Partially Refunded</option>
          <option value="refunded">Refunded</option>
        </select>

        <select
          aria-label="Filter by date range"
          value={dateRange}
          onChange={(e) => {
            setDateRange(e.target.value as typeof dateRange);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
        >
          <option value="all">Date: All Time</option>
          <option value="today">Today</option>
          <option value="15d">Last 15 Days</option>
          <option value="30d">Last 30 Days</option>
          <option value="90d">Last 3 Months</option>
          <option value="custom">Custom Range</option>
        </select>

        {dateRange === "custom" && (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              aria-label="From date"
              value={customFrom}
              onChange={(e) => {
                setCustomFrom(e.target.value);
                setPage(1);
              }}
              className="h-10 w-36 text-xs"
            />
            <span className="text-xs text-ink-muted">to</span>
            <Input
              type="date"
              aria-label="To date"
              value={customTo}
              onChange={(e) => {
                setCustomTo(e.target.value);
                setPage(1);
              }}
              className="h-10 w-36 text-xs"
            />
          </div>
        )}
      </div>

      </>}

      {/* Clean Orders Table */}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {paged.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="mx-auto size-8 text-ink-muted/60" />
            <p className="mt-3 text-sm font-semibold text-charcoal">No orders found</p>
            <p className="mt-1 text-xs text-ink-muted">
              {scope ? "No orders match this dashboard filter." : "Try adjusting your search or status filters."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-line bg-ivory/75 text-xs font-semibold text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Order ID &amp; Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Order Status</th>
                  <th className="px-4 py-3">Payment Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {paged.map((order) => (
                  <tr
                    key={order.id}
                    className="transition-colors hover:bg-ivory/50"
                  >
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => openDetail(order)}
                        className="font-mono text-sm font-bold text-forest hover:text-bottle hover:underline"
                      >
                        {order.orderNumber}
                      </button>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {formatDhakaDate(order.createdAt)} ·{" "}
                        {order.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-charcoal">
                        {order.customer?.fullName || "Customer"}
                      </p>
                      <p className="text-xs text-ink-muted">{order.customer?.phone}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={statusVariant(order.status)}>
                        {formatOrderStatusLabel(order.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={paymentVariant(order.paymentStatus)}>
                        {formatPaymentStatusLabel(order.paymentStatus)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-charcoal tabular-nums">
                      {formatMoney(order.totalMinor)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="admin-outline"
                          size="sm"
                          onClick={() => openDetail(order)}
                        >
                          Manage
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Print invoice for ${order.orderNumber}`}
                          onClick={() => setInvoiceOrder(order)}
                        >
                          <Printer className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {scope && scope.totalPages > 1 && (
          <nav aria-label="Order pages" className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm text-ink-muted">
            <span>Page {scope.page} of {scope.totalPages}</span>
            <div className="flex gap-3">
              {scope.page > 1 && <Link className="inline-flex min-h-11 items-center font-semibold text-bottle" href={`/admin/orders?${scope.query}&page=${scope.page - 1}`}>Previous</Link>}
              {scope.page < scope.totalPages && <Link className="inline-flex min-h-11 items-center font-semibold text-bottle" href={`/admin/orders?${scope.query}&page=${scope.page + 1}`}>Next</Link>}
            </div>
          </nav>
        )}
        {!scope && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink-muted">
            <span>
              Page {page} of {totalPages} ({filtered.length} orders)
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Simplified Single-Scroll Order Detail Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-charcoal/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${selected.orderNumber} details`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-ivory shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-lg font-bold text-forest">
                    {selected.orderNumber}
                  </h2>
                  <Badge variant={statusVariant(selected.status)}>
                    {formatOrderStatusLabel(selected.status)}
                  </Badge>
                  <Badge variant={paymentVariant(selected.paymentStatus)}>
                    {formatPaymentStatusLabel(selected.paymentStatus)}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Placed {formatDhakaDateTime(selected.createdAt)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="admin-outline"
                  size="sm"
                  onClick={() => setInvoiceOrder(selected)}
                >
                  <Printer className="size-3.5" />
                  Print Invoice
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close order details"
                  onClick={() => setSelected(null)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            {/* Single-Scroll Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Contextual Next Action Panel */}
              <section className="rounded-2xl border border-line bg-surface p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      Next Action
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-charcoal">
                      {selectedBucket === "pending" && "Verify details and confirm this order."}
                      {selectedBucket === "confirmed" && "Prepare items and mark the order as packed."}
                      {selectedBucket === "packed" && "Hand over parcel and mark as shipped."}
                      {selectedBucket === "shipped" && "Mark as delivered once customer receives parcel."}
                      {selectedBucket === "delivered" && selectedPayStatus !== "paid" && selectedPayStatus !== "refunded" &&
                        "Order delivered — mark as paid once DEKOY receives the COD payment."}
                      {selectedBucket === "delivered" && selectedPayStatus === "paid" &&
                        "Order completed — delivered and paid."}
                      {selectedBucket === "cancelled" && "This order was cancelled before shipment."}
                      {selectedBucket === "returned" && "Return recorded for this order."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedBucket === "pending" && (
                      <LoadingButton
                        type="button"
                        variant="admin"
                        size="sm"
                        isLoading={savingAction}
                        loadingText="Confirming..."
                        onClick={() =>
                          advanceStatus(
                            selected,
                            "confirmed",
                            `Order ${selected.orderNumber} confirmed.`
                          )
                        }
                      >
                        <CheckCircle2 className="size-4" />
                        Confirm Order
                      </LoadingButton>
                    )}

                    {selectedBucket === "confirmed" && (
                      <LoadingButton
                        type="button"
                        variant="admin"
                        size="sm"
                        isLoading={savingAction}
                        loadingText="Updating..."
                        onClick={() =>
                          advanceStatus(
                            selected,
                            "packed",
                            `Order ${selected.orderNumber} marked as Packed.`
                          )
                        }
                      >
                        <Package className="size-4" />
                        Mark as Packed
                      </LoadingButton>
                    )}

                    {selectedBucket === "packed" && (
                      <Button
                        type="button"
                        variant="admin"
                        size="sm"
                        onClick={() => setActiveModal("ship")}
                      >
                        <Truck className="size-4" />
                        Mark as Shipped
                      </Button>
                    )}

                    {selectedBucket === "shipped" && (
                      <LoadingButton
                        type="button"
                        variant="admin"
                        size="sm"
                        isLoading={savingAction}
                        loadingText="Updating..."
                        onClick={() =>
                          advanceStatus(
                            selected,
                            "delivered",
                            `Order ${selected.orderNumber} marked as Delivered.`
                          )
                        }
                      >
                        <CheckCircle2 className="size-4" />
                        Mark as Delivered
                      </LoadingButton>
                    )}

                    {selectedBucket === "delivered" &&
                      selectedPayStatus !== "paid" &&
                      selectedPayStatus !== "refunded" && (
                        <Button
                          type="button"
                          variant="admin"
                          size="sm"
                          onClick={() => setActiveModal("paid")}
                        >
                          <Banknote className="size-4" />
                          Mark as Paid
                        </Button>
                      )}

                    {selectedBucket === "delivered" && selectedPayStatus === "paid" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-sage px-3 py-1.5 text-xs font-semibold text-forest">
                        <CheckCircle2 className="size-3.5" />
                        Order Completed
                      </span>
                    )}

                    {canCancelSelected && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveModal("cancel")}
                        className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <XCircle className="size-3.5" />
                        Cancel Order
                      </Button>
                    )}

                    {canReturnSelected && (
                      <Button
                        type="button"
                        variant="admin-outline"
                        size="sm"
                        onClick={() => setActiveModal("return")}
                      >
                        <RotateCcw className="size-3.5" />
                        {selectedBucket === "shipped" ? "Mark as Returned" : "Return Items"}
                      </Button>
                    )}

                    {selectedRefundableMinor > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveModal("refund")}
                        className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        Record Refund
                      </Button>
                    )}
                  </div>
                </div>

                {/* Visual Order Progress Bar */}
                {selectedBucket !== "cancelled" && selectedBucket !== "returned" && (
                  <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-line">
                    {FLOW_STEPS.map((step, idx) => {
                      const done = activeStepIdx >= idx;
                      return (
                        <div key={step.key} className="space-y-1.5">
                          <div
                            className={cn(
                              "h-1.5 rounded-full transition-colors",
                              done ? "bg-bottle" : "bg-subtle"
                            )}
                          />
                          <p
                            className={cn(
                              "text-[11px] font-medium",
                              done ? "text-forest font-semibold" : "text-ink-muted"
                            )}
                          >
                            {step.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Payment Discrepancy Notice (if flagged) */}
              {selected.paymentDiscrepancy?.flaggedAt && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Payment Discrepancy Flagged</p>
                    <p className="mt-0.5">{selected.paymentDiscrepancy.note}</p>
                  </div>
                </div>
              )}

              {/* Customer & Delivery Details */}
              <section className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
                  <MapPin className="size-3.5 text-bottle" />
                  Customer &amp; Delivery Details
                </h3>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-charcoal">
                      {selected.customer?.fullName}
                    </p>
                    <p className="text-xs text-ink-muted">{selected.customer?.phone}</p>
                    {selected.customer?.altPhone && (
                      <p className="text-xs text-ink-muted">
                        Alt: {selected.customer.altPhone}
                      </p>
                    )}
                    {selected.customer?.email && (
                      <p className="text-xs text-ink-muted">{selected.customer.email}</p>
                    )}
                  </div>
                  <div className="text-xs text-charcoal space-y-1">
                    <p>
                      {selected.customer?.addressLine1}
                      {selected.customer?.area ? `, ${selected.customer.area}` : ""}
                      {selected.customer?.district
                        ? `, ${selected.customer.district}`
                        : selected.customer?.city
                          ? `, ${selected.customer.city}`
                          : ""}
                    </p>
                    {selected.deliveryZoneName && (
                      <p className="text-ink-muted">
                        Zone: <strong className="text-charcoal">{selected.deliveryZoneName}</strong>
                        {selected.deliveryEstimatedDays
                          ? ` · Est. ${selected.deliveryEstimatedDays}`
                          : ""}
                      </p>
                    )}
                    {selected.customer?.deliveryNote && (
                      <p className="text-ink-muted">
                        Note: {selected.customer.deliveryNote}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Ordered Products (No Internal Cost Exposed) */}
              <section className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                  Ordered Products
                </h3>
                <ul className="divide-y divide-line">
                  {(selected.items || []).map((item) => (
                    <li
                      key={`${item.sku}-${item.size}`}
                      className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-subtle">
                        {item.image ? (
                          <Image
                            src={item.image}
                            alt={item.productName}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[10px] font-semibold text-ink-muted">
                            DEKOY
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-charcoal">
                          {item.productName}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {item.color} · Size {item.size} · SKU: {item.sku}
                        </p>
                        {(item.returnedQty ?? 0) > 0 && (
                          <p className="text-[11px] font-medium text-destructive">
                            Returned: {item.returnedQty} of {item.quantity}
                          </p>
                        )}
                      </div>
                      <div className="text-right text-xs shrink-0 tabular-nums">
                        <p className="text-ink-muted">
                          {item.quantity} × {formatMoney(item.unitPriceMinor)}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-charcoal">
                          {formatMoney(item.lineTotalMinor)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Order Summary */}
              <section className="rounded-2xl border border-line bg-surface p-4 space-y-2.5 text-sm">
                <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                  Order Summary
                </h3>
                <div className="space-y-1.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Product Subtotal</span>
                    <span>{formatMoney(selected.subtotalMinor)}</span>
                  </div>
                  {(selected.discountMinor ?? 0) > 0 && (
                    <div className="flex justify-between text-bottle">
                      <span>
                        Discount{selected.discountCode ? ` (${selected.discountCode})` : ""}
                      </span>
                      <span>−{formatMoney(selected.discountMinor ?? 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Delivery Charge</span>
                    <span>
                      {(selected.shippingMinor ?? 0) === 0
                        ? "Free"
                        : formatMoney(selected.shippingMinor ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-line pt-2 text-base font-bold text-charcoal">
                    <span>Total Payable</span>
                    <span className="text-bottle">{formatMoney(selected.totalMinor)}</span>
                  </div>
                  {(selected.paymentCollectedMinor ?? 0) > 0 && (
                    <div className="flex justify-between text-xs text-forest">
                      <span>Amount Received</span>
                      <span className="font-semibold">
                        {formatMoney(selected.paymentCollectedMinor ?? 0)}
                      </span>
                    </div>
                  )}
                  {(selected.refundMinor ?? 0) > 0 && (
                    <div className="flex justify-between text-xs text-destructive">
                      <span>Amount Refunded</span>
                      <span className="font-semibold">
                        −{formatMoney(selected.refundMinor ?? 0)}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs text-ink-muted">
                  <span>Payment Method: <strong className="text-charcoal">Cash on Delivery</strong></span>
                  <span>
                    Status:{" "}
                    <strong className="text-charcoal">
                      {formatPaymentStatusLabel(selected.paymentStatus)}
                    </strong>
                  </span>
                </div>
              </section>

              {/* Optional Courier Information & Internal Notes */}
              <section className="rounded-2xl border border-line bg-surface p-4 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                  Courier Tracking (Optional) &amp; Internal Notes
                </h3>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="det-courier">Courier Provider</Label>
                    <select
                      id="det-courier"
                      value={courierProvider}
                      onChange={(e) => setCourierProvider(e.target.value)}
                      className="flex h-9 w-full rounded-[8px] border border-line-strong bg-white px-2.5 text-xs text-charcoal"
                    >
                      {COURIER_PROVIDERS.map((p) => (
                        <option key={p || "none"} value={p}>
                          {p || "Not assigned"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="det-tracking">Consignment / Tracking Number</Label>
                    <Input
                      id="det-tracking"
                      value={courierTracking}
                      onChange={(e) => setCourierTracking(e.target.value)}
                      placeholder="Optional tracking ID"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="det-url">Tracking URL</Label>
                    {courierUrl && (
                      <a
                        href={courierUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-bottle hover:underline"
                      >
                        Open link <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                  <Input
                    id="det-url"
                    value={courierUrl}
                    onChange={(e) => setCourierUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="det-notes">Internal Admin Notes (Private)</Label>
                  <Textarea
                    id="det-notes"
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Call verification notes, delivery remarks..."
                    className="text-xs"
                  />
                </div>

                <div className="flex justify-end">
                  <LoadingButton
                    type="button"
                    variant="admin-outline"
                    size="sm"
                    isLoading={savingMeta}
                    loadingText="Saving..."
                    onClick={saveNotesAndCourier}
                  >
                    <Save className="size-3.5" />
                    Save Details
                  </LoadingButton>
                </div>
              </section>

              {/* Chronological Order History */}
              <section className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
                  <Clock className="size-3.5 text-bottle" />
                  Order History
                </h3>
                <ol className="space-y-3 border-l-2 border-sage pl-4">
                  {[...(selected.statusHistory ?? [])]
                    .reverse()
                    .map((entry, idx) => (
                      <li key={`${entry.changedAt}-${idx}`} className="relative text-xs">
                        <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-bottle ring-4 ring-surface" />
                        <p className="font-semibold text-charcoal">
                          {entry.note || formatOrderStatusLabel(entry.status)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {formatDhakaDateTime(entry.changedAt)}
                          {entry.actorEmail && entry.actorEmail !== "system"
                            ? ` · ${entry.actorEmail}`
                            : ""}
                        </p>
                      </li>
                    ))}
                </ol>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      {selected && activeModal === "ship" && (
        <ShipOrderModal
          order={selected}
          onClose={() => setActiveModal(null)}
          onCompleted={syncUpdatedOrder}
        />
      )}
      {selected && activeModal === "paid" && (
        <MarkAsPaidModal
          order={selected}
          onClose={() => setActiveModal(null)}
          onCompleted={syncUpdatedOrder}
        />
      )}
      {selected && activeModal === "cancel" && (
        <QuickCancelOrderModal
          order={selected}
          onClose={() => setActiveModal(null)}
          onCompleted={syncUpdatedOrder}
        />
      )}
      {selected && activeModal === "return" && (
        <QuickReturnOrderModal
          order={selected}
          onClose={() => setActiveModal(null)}
          onCompleted={syncUpdatedOrder}
        />
      )}
      {selected && activeModal === "refund" && (
        <RecordRefundModal
          order={selected}
          onClose={() => setActiveModal(null)}
          onCompleted={syncUpdatedOrder}
        />
      )}

      {/* Customer Invoice Preview & Print Modal */}
      {invoiceOrder && (
        <InvoicePreviewModal
          order={invoiceOrder}
          siteSettings={siteSettings}
          onClose={() => setInvoiceOrder(null)}
        />
      )}
    </div>
  );
}
