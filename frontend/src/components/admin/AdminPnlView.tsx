"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, TrendingUp, Wallet } from "lucide-react";
import { formatMoney } from "@/lib/money";
import {
  DateRangeFilter,
  type DateRangeValue,
} from "@/components/admin/DateRangeFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PnlSummary {
  grossSalesMinor: number;
  discountsMinor: number;
  productRefundsMinor: number;
  netSalesRevenueMinor: number;
  cogsMinor: number;
  missingCostUnits: number;
  grossProfitMinor: number;
  grossProfitMarginPct: number;
  recognizedShippingMinor: number;
  otherIncomeMinor: number;
  operatingExpensesMinor: number;
  inventoryPurchasesMinor: number;
  totalRecognizedRevenueMinor: number;
  netProfitMinor: number;
  netProfitMarginPct: number;
  unpaidCodReceivablesMinor: number;
  collectedCashMinor: number;
}

interface ProfitRow {
  key: string;
  label: string;
  units: number;
  revenueMinor: number;
  cogsMinor: number;
  missingCostUnits: number;
  grossProfitMinor: number;
  grossMarginPct: number;
}

interface OrderProfitRow {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  customerName: string;
  netSalesMinor: number;
  cogsMinor: number;
  missingCostUnits: number;
  grossProfitMinor: number;
  grossMarginPct: number;
  createdAt: string;
}

interface PnlPayload {
  range: { preset: string; from: string; to: string };
  summary: PnlSummary;
  expensesByCategory: Array<{ category: string; amountMinor: number }>;
  profitability: {
    byProduct: ProfitRow[];
    byVariant: ProfitRow[];
    byCategory: ProfitRow[];
    byCollection: ProfitRow[];
    byOrder: OrderProfitRow[];
  };
}

type ProfitTab = "byProduct" | "byVariant" | "byCategory" | "byCollection" | "byOrder";

export function AdminPnlView({ initialRange }: { initialRange?: DateRangeValue }) {
  const [range, setRange] = useState<DateRangeValue>(() => {
    if (initialRange) return initialRange;
    const today = new Date().toISOString().slice(0, 10);
    return { preset: "30d", from: today, to: today };
  });
  const [data, setData] = useState<PnlPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<ProfitTab>("byProduct");

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams({ preset: range.preset });
    if (range.preset === "custom") {
      qs.set("from", range.from);
      qs.set("to", range.to);
    }
    fetch(`/api/admin/finance/pnl?${qs.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setData(json);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range, reloadTick]);

  const loadPnl = useCallback(async () => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const s = data?.summary;
  const exportUrl = `/api/admin/exports/csv?report=profit&preset=${range.preset}${
    range.preset === "custom" ? `&from=${range.from}&to=${range.to}` : ""
  }`;

  const netCashFlowMinor =
    (s?.collectedCashMinor ?? 0) +
    (s?.otherIncomeMinor ?? 0) -
    (s?.operatingExpensesMinor ?? 0) -
    (s?.inventoryPurchasesMinor ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Financial Statement</p>
          <h1 className="section-heading text-3xl">Profit & Loss (P&L)</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Calculated strictly from delivered order snapshots (Asia/Dhaka). Historical profit never
            mutates when current product costs change.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={range} onChange={setRange} loading={loading} />
          <a
            href={exportUrl}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-xs font-semibold text-charcoal hover:bg-sage/40"
          >
            <Download className="size-3.5" />
            Export CSV
          </a>
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => loadPnl()}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Headline Margin Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs text-ink-muted">Net Sales Revenue</p>
          <p className="mt-1.5 text-2xl font-semibold text-charcoal">
            {formatMoney(s?.netSalesRevenueMinor ?? 0)}
          </p>
          <p className="text-[11px] text-ink-muted">Gross − Discounts − Refunds</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs text-ink-muted">Gross Profit</p>
          <p className="mt-1.5 text-2xl font-semibold text-forest">
            {s?.missingCostUnits ? "Incomplete" : formatMoney(s?.grossProfitMinor ?? 0)}
          </p>
          <p className="text-[11px] text-bottle font-semibold">
            {s?.missingCostUnits ? "Missing historical product costs" : `${s?.grossProfitMarginPct ?? 0}% Gross Margin`}
          </p>
        </div>
        <div className="rounded-2xl border border-bottle/30 bg-forest p-5 text-ivory">
          <p className="text-xs text-sage">Net Profit</p>
          <p className="mt-1.5 text-2xl font-semibold text-white">
            {s?.missingCostUnits ? "Incomplete" : formatMoney(s?.netProfitMinor ?? 0)}
          </p>
          <p className="text-[11px] text-sage font-semibold">
            {s?.missingCostUnits ? `Known costs only · ${formatMoney(s.netProfitMinor)}` : `${s?.netProfitMarginPct ?? 0}% Net Margin`}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs text-ink-muted">Unpaid COD Receivables</p>
          <p className="mt-1.5 text-2xl font-semibold text-amber-800">
            {formatMoney(s?.unpaidCodReceivablesMinor ?? 0)}
          </p>
          <p className="text-[11px] text-ink-muted">
            Collected Cash: {formatMoney(s?.collectedCashMinor ?? 0)}
          </p>
        </div>
      </div>

      {/* Two-Column P&L Statement + Cash Flow vs Profitability */}
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3 rounded-2xl border border-line bg-surface p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-base font-semibold text-charcoal flex items-center gap-2">
              <TrendingUp className="size-4 text-bottle" />
              Income Statement ({data?.range.from ?? "—"} to {data?.range.to ?? "—"})
            </h2>
            <Badge variant="sage">BDT (৳)</Badge>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-muted">Gross Product Sales</span>
              <span className="font-medium">{formatMoney(s?.grossSalesMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Less: Promotional Discounts</span>
              <span>-{formatMoney(s?.discountsMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Less: Product Refunds & Returns</span>
              <span>-{formatMoney(s?.productRefundsMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2 font-semibold text-charcoal">
              <span>Net Sales Revenue</span>
              <span>{formatMoney(s?.netSalesRevenueMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Less: Cost of Goods Sold (Historical COGS)</span>
              <span>-{formatMoney(s?.cogsMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2 font-semibold text-forest">
              <span>Gross Profit{s?.missingCostUnits ? "" : ` (${s?.grossProfitMarginPct ?? 0}%)`}</span>
              <span>{s?.missingCostUnits ? "Incomplete" : formatMoney(s?.grossProfitMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between text-ink-muted pt-1">
              <span>Add: Recognized Shipping Income</span>
              <span>+{formatMoney(s?.recognizedShippingMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Add: Other Business Income</span>
              <span>+{formatMoney(s?.otherIncomeMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between text-destructive">
              <span>Less: Operating Expenses</span>
              <span>-{formatMoney(s?.operatingExpensesMinor ?? 0)}</span>
            </div>
            <div className="flex justify-between border-t-2 border-forest/25 pt-3 text-base font-bold text-forest">
              <span>Net Profit{s?.missingCostUnits ? "" : ` (${s?.netProfitMarginPct ?? 0}%)`}</span>
              <span>{s?.missingCostUnits ? "Incomplete" : formatMoney(s?.netProfitMinor ?? 0)}</span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-2 space-y-5">
          {/* Cash Flow vs Profitability */}
          <div className="rounded-2xl border border-line bg-surface p-6 space-y-3">
            <h2 className="text-base font-semibold text-charcoal flex items-center gap-2">
              <Wallet className="size-4 text-bottle" />
              Cash Flow vs. Profitability (COD)
            </h2>
            <p className="text-xs text-ink-muted">
              Separates accrued net profit from actual cash collected and inventory cash outlays.
            </p>
            <div className="space-y-2 text-xs pt-1">
              <div className="flex justify-between">
                <span className="text-ink-muted">Collected Order Cash (Paid)</span>
                <span className="font-semibold text-bottle">
                  +{formatMoney(s?.collectedCashMinor ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Unpaid COD Receivables</span>
                <span className="font-semibold text-amber-800">
                  {formatMoney(s?.unpaidCodReceivablesMinor ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Other Income Collected</span>
                <span className="font-semibold">+{formatMoney(s?.otherIncomeMinor ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Operating Expense Outflow</span>
                <span className="font-semibold text-destructive">
                  -{formatMoney(s?.operatingExpensesMinor ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Inventory Purchase Outflow</span>
                <span className="font-semibold text-destructive">
                  -{formatMoney(s?.inventoryPurchasesMinor ?? 0)}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-sm font-bold text-charcoal">
                <span>Net Cash Position (Period)</span>
                <span className={netCashFlowMinor >= 0 ? "text-bottle" : "text-destructive"}>
                  {formatMoney(netCashFlowMinor)}
                </span>
              </div>
            </div>
          </div>

          {/* Operating Expense Breakdown */}
          <div className="rounded-2xl border border-line bg-surface p-6 space-y-3">
            <h2 className="text-sm font-semibold text-charcoal">Expense Breakdown</h2>
            {(data?.expensesByCategory ?? []).length === 0 ? (
              <p className="text-xs text-ink-muted">No operating expenses recorded in this period.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {data?.expensesByCategory.map((e) => (
                  <li key={e.category} className="flex items-center justify-between">
                    <span className="text-charcoal">{e.category}</span>
                    <span className="font-semibold text-charcoal">
                      {formatMoney(e.amountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Multi-Dimensional Profitability Tables */}
      <section className="rounded-2xl border border-line bg-surface p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Profitability Breakdown
            </h2>
            <p className="text-xs text-ink-muted">
              Gross profit and margin calculated from immutable order-time cost snapshots.
            </p>
          </div>
          <div className="inline-flex flex-wrap rounded-full border border-line bg-ivory p-1">
            {(
              [
                ["byProduct", "Product"],
                ["byVariant", "Variant"],
                ["byCategory", "Category"],
                ["byCollection", "Collection"],
                ["byOrder", "Order"],
              ] as Array<[ProfitTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  tab === key ? "bg-bottle text-white" : "text-ink-muted hover:text-charcoal"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {tab === "byOrder" ? (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="py-2.5">Order</th>
                  <th className="py-2.5">Customer</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5 text-right">Net Sales</th>
                  <th className="py-2.5 text-right">COGS</th>
                  <th className="py-2.5 text-right">Gross Profit</th>
                  <th className="py-2.5 text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(data?.profitability.byOrder ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-ink-muted">
                      No delivered or returned orders in this range.
                    </td>
                  </tr>
                ) : (
                  data?.profitability.byOrder.map((o) => (
                    <tr key={o.orderNumber}>
                      <td className="py-2.5 font-semibold text-charcoal">{o.orderNumber}</td>
                      <td className="py-2.5 text-ink-muted">{o.customerName}</td>
                      <td className="py-2.5">
                        <Badge variant={o.status === "delivered" ? "sage" : "destructive"}>
                          {o.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">{formatMoney(o.netSalesMinor)}</td>
                      <td className="py-2.5 text-right text-ink-muted">
                        {formatMoney(o.cogsMinor)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-forest">
                        {o.missingCostUnits ? "Incomplete" : formatMoney(o.grossProfitMinor)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-bottle">
                        {o.missingCostUnits ? "—" : `${o.grossMarginPct}%`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="py-2.5">Name</th>
                  <th className="py-2.5 text-right">Net Units</th>
                  <th className="py-2.5 text-right">Net Revenue</th>
                  <th className="py-2.5 text-right">COGS</th>
                  <th className="py-2.5 text-right">Gross Profit</th>
                  <th className="py-2.5 text-right">Gross Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(data?.profitability[tab] ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-ink-muted">
                      No recognized sales data in this range.
                    </td>
                  </tr>
                ) : (
                  data?.profitability[tab].map((row) => (
                    <tr key={row.key}>
                      <td className="py-2.5 font-semibold text-charcoal">{row.label}</td>
                      <td className="py-2.5 text-right">{row.units}</td>
                      <td className="py-2.5 text-right">{formatMoney(row.revenueMinor)}</td>
                      <td className="py-2.5 text-right text-ink-muted">
                        {formatMoney(row.cogsMinor)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-forest">
                        {row.missingCostUnits ? "Incomplete" : formatMoney(row.grossProfitMinor)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-bottle">
                        {row.missingCostUnits ? "—" : `${row.grossMarginPct}%`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
