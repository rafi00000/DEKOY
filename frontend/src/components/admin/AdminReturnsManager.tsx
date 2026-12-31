"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  RotateCcw,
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
import { ImageUploaderField } from "@/components/admin/ImageUploaderField";

interface ReturnItemRow {
  productId: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceMinor: number;
  condition: "pending" | "sellable" | "damaged" | "non_sellable" | "requires_inspection";
  restockedQty: number;
  replacementSku?: string;
}

interface ReturnRequestRow {
  id: string;
  returnNumber: string;
  orderId: string;
  orderNumber: string;
  type: "return" | "exchange";
  status: string;
  reason: string;
  items: ReturnItemRow[];
  returnCourier?: string;
  returnTrackingNumber?: string;
  returnCourierChargeMinor?: number;
  internalNotes?: string;
  createdAt: string;
}

interface DeliveredOrderOption {
  id: string;
  orderNumber: string;
  customer: { fullName: string; phone: string };
  items: Array<{
    sku: string;
    productName: string;
    size: string;
    color: string;
    quantity: number;
    returnedQty?: number;
  }>;
}

const NEXT_RETURN_ACTIONS: Record<string, Array<{ status: string; label: string }>> = {
  requested: [
    { status: "approved", label: "Approve Return" },
    { status: "rejected", label: "Reject" },
  ],
  approved: [{ status: "received", label: "Mark as Received" }],
  in_transit: [{ status: "received", label: "Mark as Received" }],
  received: [],
  under_inspection: [],
  completed: [],
  rejected: [],
};

export function AdminReturnsManager({ initialStatus = "" }: { initialStatus?: string }) {
  const [returns, setReturns] = useState<ReturnRequestRow[]>([]);
  const [deliveredOrders, setDeliveredOrders] = useState<DeliveredOrderOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [reloadTick, setReloadTick] = useState(0);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [retType, setRetType] = useState<"return" | "exchange">("return");
  const [retReason, setRetReason] = useState("Size issue");
  const [retCourier, setRetCourier] = useState("");
  const [retNotes, setRetNotes] = useState("");
  const [retEvidenceImg, setRetEvidenceImg] = useState("");
  const [retImgBusy, setRetImgBusy] = useState(false);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);

  // Inspect modal
  const [inspectTarget, setInspectTarget] = useState<ReturnRequestRow | null>(null);
  const [condMap, setCondMap] = useState<Record<string, string>>({});
  const [inspectNote, setInspectNote] = useState("");

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams();
    if (statusFilter) qs.set("status", statusFilter);
    if (query.trim()) qs.set("q", query.trim());

    Promise.all([
      fetch(`/api/admin/returns?${qs.toString()}`, { cache: "no-store" }),
      fetch("/api/admin/orders?status=delivered&limit=100", { cache: "no-store" }),
    ])
      .then(async ([rRes, oRes]) => {
        const rJson = rRes.ok ? await rRes.json() : [];
        const oJson = oRes.ok ? await oRes.json() : [];
        if (!cancelled) {
          setReturns(Array.isArray(rJson) ? rJson : []);
          setDeliveredOrders(Array.isArray(oJson) ? oJson : []);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [statusFilter, query, reloadTick]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const selectedOrder = deliveredOrders.find((o) => o.id === selectedOrderId);

  const openCreateModal = () => {
    setCreateOpen(true);
    setSelectedOrderId(deliveredOrders[0]?.id ?? "");
    setRetType("return");
    setRetReason("Size exchange requested");
    setRetCourier("");
    setRetNotes("");
    setQtyMap({});
  };

  const handleCreateReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) {
      toast.error("Select a delivered order");
      return;
    }
    const items = selectedOrder.items
      .map((i) => ({ sku: i.sku, quantity: qtyMap[i.sku] ?? 0 }))
      .filter((i) => i.quantity > 0);
    if (items.length === 0) {
      toast.error("Select at least one item quantity to return");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          type: retType,
          reason: retReason.trim(),
          returnCourier: retCourier.trim(),
          internalNotes: retNotes.trim(),
          images: retEvidenceImg ? [retEvidenceImg] : [],
          items,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Could not create return request");
        return;
      }
      toast.success(`${json.returnNumber} created`);
      setCreateOpen(false);
      refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const advanceReturnStatus = async (ret: ReturnRequestRow, nextStatus: string) => {
    const res = await fetch(`/api/admin/returns/${ret.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.message || "Failed to update return status");
      return;
    }
    toast.success(`${ret.returnNumber} marked ${nextStatus.replace(/_/g, " ")}`);
    refresh();
  };

  const openInspectModal = (ret: ReturnRequestRow) => {
    setInspectTarget(ret);
    const map: Record<string, string> = {};
    ret.items.forEach((i) => {
      map[i.sku] = i.condition === "pending" ? "sellable" : i.condition;
    });
    setCondMap(map);
    setInspectNote("");
  };

  const handleSubmitInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/returns/${inspectTarget.id}/inspect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: inspectTarget.items.map((i) => ({
            sku: i.sku,
            condition: condMap[i.sku] ?? "sellable",
          })),
          completeReturn: true,
          note: inspectNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Inspection failed");
        return;
      }
      toast.success(`${inspectTarget.returnNumber} inspected — sellable stock restored`);
      setInspectTarget(null);
      refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Returns &amp; Exchanges</p>
          <h1 className="section-heading text-3xl">Returns ({returns.length})</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Approve return requests, confirm physical receipt, inspect condition, and restock sellable items.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon-sm" onClick={refresh}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button type="button" variant="brand" size="pill-sm" onClick={openCreateModal}>
            <Plus className="size-3.5" />
            New Return / Exchange
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search RET #, Order ID, reason..."
            className="h-9 w-64 ps-9 text-xs"
          />
        </div>
        <select
          aria-label="Filter return status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold"
        >
          <option value="">All Return Statuses</option>
          <option value="open">Open Returns</option>
          {["requested", "approved", "received", "completed", "rejected"].map(
            (s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            )
          )}
        </select>
      </div>

      {/* Returns List */}
      {returns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center text-sm text-ink-muted">
          {loading ? "Loading returns..." : "No return or exchange requests recorded yet."}
        </div>
      ) : (
        <div className="space-y-3">
          {returns.map((ret) => {
            const actions = NEXT_RETURN_ACTIONS[ret.status] ?? [];
            const canInspect = ret.status === "received" || ret.status === "under_inspection";
            return (
              <div
                key={ret.id}
                className="rounded-2xl border border-line bg-surface p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-forest">
                        {ret.returnNumber}
                      </span>
                      <Badge variant="sand">{ret.orderNumber}</Badge>
                      <Badge variant={ret.type === "exchange" ? "sage" : "default"}>
                        {ret.type}
                      </Badge>
                      <Badge
                        variant={
                          ret.status === "completed"
                            ? "default"
                            : ret.status === "rejected"
                              ? "destructive"
                              : "sage"
                        }
                      >
                        {ret.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">
                      Reason: <strong className="text-charcoal">{ret.reason}</strong> ·{" "}
                      {new Date(ret.createdAt).toLocaleDateString("en-GB")}
                      {ret.returnCourier ? ` · Courier: ${ret.returnCourier}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {actions.map((a) => (
                      <Button
                        key={a.status}
                        type="button"
                        variant={a.status === "rejected" ? "outline" : "brand-outline"}
                        size="pill-sm"
                        onClick={() => advanceReturnStatus(ret, a.status)}
                      >
                        {a.label}
                      </Button>
                    ))}
                    {canInspect && (
                      <Button
                        type="button"
                        variant="brand"
                        size="pill-sm"
                        onClick={() => openInspectModal(ret)}
                      >
                        <ClipboardCheck className="size-3.5" />
                        Inspect &amp; Restock
                      </Button>
                    )}
                  </div>
                </div>

                <ul className="divide-y divide-line border-t border-line pt-2 text-xs">
                  {ret.items.map((item) => (
                    <li key={item.sku} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>
                        <strong>{item.productName}</strong> ({item.color} · {item.size}) ×{" "}
                        {item.quantity} · <span className="font-mono">{item.sku}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            item.condition === "sellable"
                              ? "default"
                              : item.condition === "damaged" || item.condition === "non_sellable"
                                ? "destructive"
                                : "sand"
                          }
                        >
                          {item.condition.replace(/_/g, " ")}
                        </Badge>
                        <span className="font-semibold">
                          {formatMoney(item.unitPriceMinor * item.quantity)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Return Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form
            onSubmit={handleCreateReturn}
            className="max-h-[90svh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-charcoal flex items-center gap-2">
                <RotateCcw className="size-4 text-bottle" />
                Create Return / Exchange
              </h2>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setCreateOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ret-order">Delivered Order *</Label>
                <select
                  id="ret-order"
                  required
                  value={selectedOrderId}
                  onChange={(e) => {
                    setSelectedOrderId(e.target.value);
                    setQtyMap({});
                  }}
                  className="flex h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="">Select delivered order...</option>
                  {deliveredOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} — {o.customer.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ret-type">Request Type</Label>
                <select
                  id="ret-type"
                  value={retType}
                  onChange={(e) => setRetType(e.target.value as "return" | "exchange")}
                  className="flex h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="return">Return</option>
                  <option value="exchange">Size Exchange</option>
                </select>
              </div>
            </div>

            {selectedOrder && (
              <div className="space-y-2 rounded-xl border border-line bg-ivory p-3.5 text-xs">
                <p className="font-semibold text-charcoal">Select Item Quantities to Return</p>
                {selectedOrder.items.map((item) => {
                  const maxQty = Math.max(0, item.quantity - (item.returnedQty ?? 0));
                  return (
                    <div key={item.sku} className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-charcoal">{item.productName}</p>
                        <p className="text-[11px] text-ink-muted">
                          {item.color} · {item.size} (Max: {maxQty})
                        </p>
                      </div>
                      <Input
                        type="number"
                        min={0}
                        max={maxQty}
                        value={qtyMap[item.sku] ?? 0}
                        onChange={(e) =>
                          setQtyMap((prev) => ({
                            ...prev,
                            [item.sku]: Math.min(maxQty, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="h-8 w-20 text-right text-xs"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ret-reason">Reason *</Label>
              <Input
                id="ret-reason"
                required
                value={retReason}
                onChange={(e) => setRetReason(e.target.value)}
                placeholder="Size didn't fit, damaged item, wrong color..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ret-courier">Return Courier (Optional)</Label>
              <Input
                id="ret-courier"
                value={retCourier}
                onChange={(e) => setRetCourier(e.target.value)}
                placeholder="Pathao / Steadfast / RedX"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ret-notes">Internal Notes</Label>
              <Textarea
                id="ret-notes"
                rows={2}
                value={retNotes}
                onChange={(e) => setRetNotes(e.target.value)}
              />
            </div>

            <ImageUploaderField
              label="Return Evidence Photo (Optional, Private)"
              hint="Stored separately in private dekoy/returns folder (max 1200px WebP)."
              value={retEvidenceImg}
              onChange={setRetEvidenceImg}
              onBusyChange={setRetImgBusy}
              preset="return_evidence"
              aspect="portrait"
              showPolicyNotice={false}
            />

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="brand-outline" size="pill-sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={submitting}
                disabled={submitting || retImgBusy}
                variant="brand"
                size="pill-sm"
              >
                {retImgBusy ? "Uploading Evidence..." : "Create Request"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Inspection Modal */}
      {inspectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form
            onSubmit={handleSubmitInspection}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h2 className="text-lg font-semibold text-charcoal flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-bottle" />
                  Inspect Returned Items ({inspectTarget.returnNumber})
                </h2>
                <p className="text-xs text-ink-muted">
                  Only items marked <strong>Good Condition / Sellable</strong> will be restored to
                  available inventory.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setInspectTarget(null)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="space-y-3">
              {inspectTarget.items.map((item) => (
                <div
                  key={item.sku}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-ivory p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-charcoal">{item.productName}</p>
                    <p className="text-ink-muted">
                      {item.color} · {item.size} × {item.quantity} ({item.sku})
                    </p>
                  </div>
                  <select
                    value={condMap[item.sku] ?? "sellable"}
                    onChange={(e) =>
                      setCondMap((prev) => ({ ...prev, [item.sku]: e.target.value }))
                    }
                    className="h-9 rounded-[8px] border border-line-strong bg-surface px-2.5 text-xs font-semibold"
                  >
                    <option value="sellable">Good Condition / Sellable (Restock)</option>
                    <option value="damaged">Damaged (Write-off)</option>
                    <option value="non_sellable">Non-sellable (Separate)</option>
                    <option value="requires_inspection">Requires Further Inspection</option>
                  </select>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="insp-note">Inspection Note</Label>
              <Input
                id="insp-note"
                value={inspectNote}
                onChange={(e) => setInspectNote(e.target.value)}
                placeholder="Tags intact, unworn / seam damage..."
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button
                type="button"
                variant="brand-outline"
                size="pill-sm"
                onClick={() => setInspectTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={submitting} variant="brand" size="pill-sm">
                Complete Inspection
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
