"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  Boxes,
  PackageCheck,
  PackageX,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface InventoryRow {
  productId: string;
  productName: string;
  productSlug: string;
  categoryName: string;
  sku: string;
  size: string;
  color: string;
  colorHex: string;
  stock: number;
  reservedStock: number;
  unitCostMinor: number;
  sellingPriceMinor: number;
  valuationMinor: number;
  threshold: number;
  health: "ok" | "low" | "out";
}

interface InventoryPayload {
  costingMethod: string;
  summary: {
    totalSkus: number;
    totalUnits: number;
    totalValuationMinor: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  items: InventoryRow[];
}

interface MovementRow {
  id: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  type: string;
  quantityDelta: number;
  unitCostMinor: number;
  previousStock: number;
  newStock: number;
  orderNumber?: string;
  note?: string;
  actorEmail?: string;
  createdAt: string;
}

type InventoryFilter = "all" | "low" | "out" | "ok" | "missing-cost";

export function AdminInventoryManager({ initialHealth = "all" }: { initialHealth?: InventoryFilter }) {
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [healthFilter, setHealthFilter] = useState<InventoryFilter>(initialHealth);
  const [tab, setTab] = useState<"stock" | "movements">("stock");

  // Adjustment modal
  const [target, setTarget] = useState<InventoryRow | null>(null);
  const [adjType, setAdjType] = useState<"addition" | "adjustment" | "damaged" | "return_restock">("addition");
  const [qtyDelta, setQtyDelta] = useState("10");
  const [unitCostBdt, setUnitCostBdt] = useState("");
  const [recordPurchaseExpense, setRecordPurchaseExpense] = useState(true);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/admin/inventory", { cache: "no-store" }),
      fetch("/api/admin/inventory/movements", { cache: "no-store" }),
    ])
      .then(async ([invRes, movRes]) => {
        const inv = invRes.ok ? await invRes.json() : null;
        const mov = movRes.ok ? await movRes.json() : null;
        if (!cancelled) {
          if (inv) setData(inv);
          if (mov) setMovements(mov);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const openAdjust = (row: InventoryRow) => {
    setTarget(row);
    setAdjType("addition");
    setQtyDelta("10");
    setUnitCostBdt(String(Math.round(row.unitCostMinor / 100)));
    setRecordPurchaseExpense(true);
    setNote("");
  };

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const delta = Math.trunc(Number(qtyDelta));
    if (!delta) {
      toast.error("Quantity change cannot be zero");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        productId: target.productId,
        sku: target.sku,
        type: adjType,
        quantityDelta: delta,
        unitCostMinor:
          unitCostBdt.trim() !== ""
            ? Math.max(0, Math.round(Number(unitCostBdt) * 100))
            : undefined,
        recordPurchaseExpense: adjType === "addition" && recordPurchaseExpense,
        note: note.trim(),
      };
      const res = await fetch("/api/admin/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to adjust inventory");
        return;
      }
      toast.success(
        `${target.sku}: stock ${json.previousStock} → ${json.newStock} (WAC ${formatMoney(json.unitCostMinor)})`
      );
      setTarget(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.items ?? []).filter((row) => {
      if (healthFilter === "missing-cost") {
        if (row.unitCostMinor > 0) return false;
      } else if (healthFilter !== "all" && row.health !== healthFilter) return false;
      if (!q) return true;
      return (
        row.productName.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.color.toLowerCase().includes(q) ||
        row.categoryName.toLowerCase().includes(q)
      );
    });
  }, [data, query, healthFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Stock & Valuation</p>
          <h1 className="section-heading text-3xl">Inventory Management</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Costing method: <strong>{data?.costingMethod ?? "Weighted Average Cost (WAC)"}</strong>.
            Atomic variant stock adjustments with complete movement audit trail.
          </p>
        </div>
        <Button type="button" variant="brand-outline" size="pill-sm" onClick={() => loadData()}>
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Total Valuation</span>
            <Wallet className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-forest">
            {formatMoney(data?.summary.totalValuationMinor ?? 0)}
          </p>
          <p className="text-[11px] text-ink-muted">Weighted Average Cost</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Units on Hand</span>
            <Boxes className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-charcoal">
            {(data?.summary.totalUnits ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-ink-muted">Across all active SKUs</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Active SKUs</span>
            <PackageCheck className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-charcoal">
            {data?.summary.totalSkus ?? 0}
          </p>
          <p className="text-[11px] text-ink-muted">Tracked variants</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="flex items-center justify-between text-xs text-amber-900">
            <span>Low-Stock Alerts</span>
            <AlertTriangle className="size-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-amber-900">
            {data?.summary.lowStockCount ?? 0}
          </p>
          <p className="text-[11px] text-amber-800">At or below threshold</p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4">
          <div className="flex items-center justify-between text-xs text-red-900">
            <span>Out of Stock</span>
            <PackageX className="size-4 text-destructive" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-destructive">
            {data?.summary.outOfStockCount ?? 0}
          </p>
          <p className="text-[11px] text-red-800">Immediate restock needed</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab("stock")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === "stock" ? "bg-bottle text-white" : "text-ink-muted hover:text-charcoal"
            }`}
          >
            Variant Stock ({data?.items.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("movements")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === "movements" ? "bg-bottle text-white" : "text-ink-muted hover:text-charcoal"
            }`}
          >
            Movement History ({movements.length})
          </button>
        </div>

        {tab === "stock" && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search SKU or product..."
                className="h-9 w-56 ps-9 text-xs"
              />
            </div>
            <select
              aria-label="Filter by stock health"
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value as InventoryFilter)}
              className="h-9 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold"
            >
              <option value="all">All Health</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
              <option value="ok">Healthy</option>
              <option value="missing-cost">Missing Purchase Cost</option>
            </select>
          </div>
        )}
      </div>

      {tab === "stock" ? (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-ivory/70 text-ink-muted">
                <th className="px-4 py-3 font-semibold">Product / Variant</th>
                <th className="px-4 py-3 font-semibold">SKU</th>
                <th className="px-4 py-3 text-right font-semibold">Available</th>
                <th className="px-4 py-3 text-right font-semibold">Unit Cost (WAC)</th>
                <th className="px-4 py-3 text-right font-semibold">Selling Price</th>
                <th className="px-4 py-3 text-right font-semibold">Valuation</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-ink-muted">
                    {loading ? "Loading inventory..." : "No matching SKU variants found."}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={`${row.productId}:${row.sku}`} className="hover:bg-ivory/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-charcoal">{row.productName}</p>
                      <p className="text-[11px] text-ink-muted">
                        {row.categoryName} · {row.color} · Size {row.size}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-charcoal">{row.sku}</td>
                    <td className="px-4 py-3 text-right font-semibold text-charcoal">
                      {row.stock}
                    </td>
                    <td className="px-4 py-3 text-right text-ink-muted">
                      {formatMoney(row.unitCostMinor)}
                    </td>
                    <td className="px-4 py-3 text-right text-charcoal">
                      {formatMoney(row.sellingPriceMinor)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-forest">
                      {formatMoney(row.valuationMinor)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          row.health === "out"
                            ? "destructive"
                            : row.health === "low"
                              ? "sand"
                              : "sage"
                        }
                      >
                        {row.health === "out"
                          ? "Out"
                          : row.health === "low"
                            ? `Low (≤${row.threshold})`
                            : "Healthy"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="brand-outline"
                        size="pill-sm"
                        onClick={() => openAdjust(row)}
                      >
                        <ArrowDownUp className="size-3.5" />
                        Adjust
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-ivory/70 text-ink-muted">
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Product & SKU</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 text-right font-semibold">Change</th>
                <th className="px-4 py-3 text-right font-semibold">Stock</th>
                <th className="px-4 py-3 text-right font-semibold">Unit Cost</th>
                <th className="px-4 py-3 font-semibold">Note / Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-ink-muted">
                      {new Date(m.createdAt).toLocaleString("en-GB")}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-charcoal">{m.productName}</p>
                      <p className="font-mono text-[11px] text-ink-muted">
                        {m.sku} ({m.color} · {m.size})
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={m.quantityDelta < 0 ? "sand" : "sage"}>
                        {m.type.replace("_", " ")}
                      </Badge>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${
                        m.quantityDelta > 0
                          ? "text-bottle"
                          : m.quantityDelta < 0
                            ? "text-destructive"
                            : "text-ink-muted"
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {m.previousStock} → <strong>{m.newStock}</strong>
                    </td>
                    <td className="px-4 py-3 text-right">{formatMoney(m.unitCostMinor)}</td>
                    <td className="px-4 py-3">
                      <p className="text-charcoal">{m.note || m.orderNumber || "—"}</p>
                      <p className="text-[11px] text-ink-muted">{m.actorEmail}</p>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {target && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form
            onSubmit={submitAdjustment}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-line pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-bottle">
                  Stock Adjustment
                </p>
                <h2 className="text-lg font-semibold text-charcoal">{target.productName}</h2>
                <p className="text-xs text-ink-muted">
                  SKU {target.sku} ({target.color} · {target.size}) · Current stock:{" "}
                  <strong>{target.stock}</strong> · Current WAC:{" "}
                  <strong>{formatMoney(target.unitCostMinor)}</strong>
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setTarget(null)}>
                <X className="size-4" />
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="adj-type">Movement Type</Label>
                <select
                  id="adj-type"
                  value={adjType}
                  onChange={(e) =>
                    setAdjType(
                      e.target.value as "addition" | "adjustment" | "damaged" | "return_restock"
                    )
                  }
                  className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="addition">Stock Addition (Restock)</option>
                  <option value="adjustment">Manual Count Adjustment (+/-)</option>
                  <option value="damaged">Damaged / Write-off (-)</option>
                  <option value="return_restock">Returned Restock (+)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adj-qty">
                  {adjType === "damaged" ? "Damaged Units" : "Quantity Delta"}
                </Label>
                <Input
                  id="adj-qty"
                  type="number"
                  required
                  value={qtyDelta}
                  onChange={(e) => setQtyDelta(e.target.value)}
                />
              </div>
            </div>

            {adjType === "addition" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="adj-cost">Purchase Unit Cost (BDT ৳) — Updates WAC</Label>
                  <Input
                    id="adj-cost"
                    type="number"
                    min={0}
                    value={unitCostBdt}
                    onChange={(e) => setUnitCostBdt(e.target.value)}
                  />
                </div>
                <label className="flex items-start gap-2.5 rounded-xl border border-line bg-ivory p-3 text-xs text-charcoal">
                  <input
                    type="checkbox"
                    checked={recordPurchaseExpense}
                    onChange={(e) => setRecordPurchaseExpense(e.target.checked)}
                    className="mt-0.5 accent-bottle"
                  />
                  <span>
                    Record as <strong>Inventory Purchase</strong> in Finance cash flow (tracked
                    separately from operating expenses so COGS is never double-counted).
                  </span>
                </label>
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="adj-note">Reason / Batch Reference</Label>
              <Input
                id="adj-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Supplier invoice #INV-409"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="brand-outline" size="pill-sm" onClick={() => setTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} variant="brand" size="pill-sm">
                {submitting ? "Updating..." : "Confirm Stock Change"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
