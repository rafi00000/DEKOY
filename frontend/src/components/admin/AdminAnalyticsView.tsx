"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/money";
import {
  DateRangeFilter,
  type DateRangeValue,
} from "@/components/admin/DateRangeFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AnalyticsPayload {
  range: { preset: string; from: string; to: string };
  lifecycleSummary?: {
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    failedDeliveryOrders: number;
    returnedOrders: number;
    deliverySuccessRatePct: number;
    cancellationRatePct: number;
    returnRatePct: number;
    unpaidCodReceivablesMinor: number;
    pendingCourierSettlementsMinor: number;
    totalSettledMinor: number;
    orderRefundsMinor: number;
    averageOrderValueMinor: number;
    returnRelatedExpensesMinor: number;
    netProfitMinor: number;
    missingCostUnits: number;
  };
  dailySeries: Array<{
    date: string;
    revenue: number;
    netProfit: number | null;
    income: number;
    expenses: number;
    orders: number;
    delivered?: number;
    returned?: number;
  }>;
  returnReasons?: Array<{ reason: string; count: number }>;
  expenseBreakdown: Array<{ category: string; amount: number; amountMinor: number }>;
  orderStatusDistribution: Array<{ status: string; count: number }>;
  bestSellingProducts: Array<{
    name: string;
    units: number;
    revenueMinor: number;
    profitMinor: number;
  }>;
  mostProfitableProducts: Array<{
    name: string;
    units: number;
    revenueMinor: number;
    profitMinor: number;
  }>;
  categoryPerformance: Array<{
    category: string;
    units: number;
    revenue: number;
    profit: number | null;
  }>;
}

const CHART_COLORS = [
  "#006A4E",
  "#003D2E",
  "#4C8B74",
  "#8BAE9C",
  "#C4A47C",
  "#6C7D74",
  "#2F5D50",
];

const EXPORT_REPORTS = [
  { key: "sales", label: "Sales CSV" },
  { key: "orders", label: "Orders CSV" },
  { key: "expenses", label: "Expenses CSV" },
  { key: "inventory", label: "Inventory CSV" },
  { key: "profit", label: "Profit CSV" },
] as const;

export function AdminAnalyticsView({ initialRange }: { initialRange?: DateRangeValue }) {
  const [range, setRange] = useState<DateRangeValue>(() => {
    if (initialRange) return initialRange;
    const today = new Date().toISOString().slice(0, 10);
    return { preset: "30d", from: today, to: today };
  });
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams({ preset: range.preset });
    if (range.preset === "custom") {
      qs.set("from", range.from);
      qs.set("to", range.to);
    }
    fetch(`/api/admin/analytics?${qs.toString()}`, { cache: "no-store" })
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

  const handleRangeChange = (next: DateRangeValue) => {
    setLoading(true);
    setRange(next);
  };

  const loadAnalytics = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const buildCsvUrl = (report: string) => {
    const qs = new URLSearchParams({ report, preset: range.preset });
    if (range.preset === "custom") {
      qs.set("from", range.from);
      qs.set("to", range.to);
    }
    return `/api/admin/exports/csv?${qs.toString()}`;
  };

  const daily = data?.dailySeries ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Business Intelligence</p>
          <h1 className="section-heading text-3xl">Analytics & Reports</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Server-aggregated MongoDB metrics ({data?.range.from ?? "—"} to {data?.range.to ?? "—"}).
            Zero fabricated charts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={range} onChange={handleRangeChange} loading={loading} />
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => loadAnalytics()}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* CSV Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 py-3.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Export Reports (CSV)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {EXPORT_REPORTS.map((rep) => (
            <a
              key={rep.key}
              href={buildCsvUrl(rep.key)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-ivory px-3 text-xs font-semibold text-charcoal hover:border-bottle hover:text-bottle"
            >
              <Download className="size-3" />
              {rep.label}
            </a>
          ))}
        </div>
      </div>

      {/* COD Lifecycle & Settlement KPI Strip */}
      {data?.lifecycleSummary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-[11px] text-ink-muted">Delivery Success Rate</p>
            <p className="mt-1 text-xl font-bold text-bottle">
              {data.lifecycleSummary.deliverySuccessRatePct}%
            </p>
            <p className="text-[10px] text-ink-muted">
              Delivered / (Delivered + Failed)
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-[11px] text-ink-muted">Cancellation Rate</p>
            <p className="mt-1 text-xl font-bold text-charcoal">
              {data.lifecycleSummary.cancellationRatePct}%
            </p>
            <p className="text-[10px] text-ink-muted">
              {data.lifecycleSummary.cancelledOrders} of {data.lifecycleSummary.totalOrders} orders
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-[11px] text-ink-muted">Return Rate</p>
            <p className="mt-1 text-xl font-bold text-amber-800">
              {data.lifecycleSummary.returnRatePct}%
            </p>
            <p className="text-[10px] text-ink-muted">
              {data.lifecycleSummary.returnedOrders} returned (of delivered)
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-[11px] text-ink-muted">Outstanding COD</p>
            <p className="mt-1 text-xl font-bold text-amber-800">
              {formatMoney(data.lifecycleSummary.unpaidCodReceivablesMinor)}
            </p>
            <p className="text-[10px] text-ink-muted">Uncollected customer COD</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-[11px] text-ink-muted">Courier Settlement Pending</p>
            <p className="mt-1 text-xl font-bold text-forest">
              {formatMoney(data.lifecycleSummary.pendingCourierSettlementsMinor)}
            </p>
            <p className="text-[10px] text-ink-muted">
              Settled: {formatMoney(data.lifecycleSummary.totalSettledMinor)}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-[11px] text-ink-muted">Total Refunds</p>
            <p className="mt-1 text-xl font-bold text-destructive">
              {formatMoney(data.lifecycleSummary.orderRefundsMinor)}
            </p>
            <p className="text-[10px] text-ink-muted">
              Return costs: {formatMoney(data.lifecycleSummary.returnRelatedExpensesMinor)}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-[11px] text-ink-muted">Average Order Value</p>
            <p className="mt-1 text-xl font-bold text-forest">
              {formatMoney(data.lifecycleSummary.averageOrderValueMinor)}
            </p>
            <p className="text-[10px] text-ink-muted">Net product sales per delivered order</p>
          </div>
        </div>
      )}

      {/* Row 1: Revenue vs Net Profit + Income vs Expenses */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Revenue vs. Net Profit Trend (৳)</h2>
            <p className="text-xs text-ink-muted">Daily recognized revenue and net profit</p>
            {!!data?.lifecycleSummary?.missingCostUnits && (
              <p className="mt-1 text-sm text-amber-900">Profit is unavailable for days with missing product costs.</p>
            )}
          </div>
          {daily.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-ink-muted">
              No transactions recorded in this date range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7E2" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue (৳)"
                    stroke="#006A4E"
                    fill="#DCE7DD"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="netProfit"
                    name="Net Profit (৳)"
                    stroke="#003D2E"
                    fill="#003D2E"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Income vs. Operating Expenses (৳)</h2>
            <p className="text-xs text-ink-muted">Daily inflow compared against operating outflow</p>
          </div>
          {daily.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-ink-muted">
              No income or expenses recorded in this date range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7E2" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="income" name="Income (৳)" fill="#006A4E" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses (৳)" fill="#C0564B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Order Trend + Expense Breakdown + Order Status Distribution */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Daily Order Volume</h2>
            <p className="text-xs text-ink-muted">Total orders placed per day</p>
          </div>
          {daily.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-ink-muted">
              No orders in this date range.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7E2" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="orders" name="Orders" fill="#003D2E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Expense Breakdown</h2>
            <p className="text-xs text-ink-muted">Operating expenses by category</p>
          </div>
          {(data?.expenseBreakdown ?? []).length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-ink-muted">
              No operating expenses in this period.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.expenseBreakdown}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {(data?.expenseBreakdown ?? []).map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">Order Status Distribution</h2>
            <p className="text-xs text-ink-muted">Pipeline breakdown for selected period</p>
          </div>
          {(data?.orderStatusDistribution ?? []).length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-ink-muted">
              No orders in this date range.
            </div>
          ) : (
            <ul className="space-y-2.5 pt-2">
              {data?.orderStatusDistribution.map((s) => (
                <li
                  key={s.status}
                  className="flex items-center justify-between rounded-xl bg-ivory px-3.5 py-2.5 text-xs"
                >
                  <Badge variant={s.status === "delivered" ? "default" : "sage"}>
                    {s.status}
                  </Badge>
                  <span className="font-semibold text-charcoal">{s.count} orders</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Row 3: Category Performance + Best-Selling & Most Profitable Products */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <h2 className="text-sm font-semibold text-charcoal">Category Performance (৳)</h2>
          {(data?.categoryPerformance ?? []).length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-ink-muted">
              No category sales in this period.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.categoryPerformance} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7E2" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="category" type="category" width={85} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="revenue" name="Revenue (৳)" fill="#006A4E" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="profit" name="Gross Profit (৳)" fill="#8BAE9C" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <h2 className="text-sm font-semibold text-charcoal">Best-Selling Products</h2>
          {(data?.bestSellingProducts ?? []).length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-muted">No product sales yet.</p>
          ) : (
            <ul className="divide-y divide-line text-xs">
              {data?.bestSellingProducts.map((p) => (
                <li key={p.name} className="flex items-center justify-between py-2.5">
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-semibold text-charcoal">{p.name}</p>
                    <p className="text-[11px] text-ink-muted">{p.units} units sold</p>
                  </div>
                  <span className="font-semibold text-bottle">
                    {formatMoney(p.revenueMinor)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <h2 className="text-sm font-semibold text-charcoal">Most Profitable Products</h2>
          {(data?.mostProfitableProducts ?? []).length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-muted">No profit data yet.</p>
          ) : (
            <ul className="divide-y divide-line text-xs">
              {data?.mostProfitableProducts.map((p) => (
                <li key={p.name} className="flex items-center justify-between py-2.5">
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-semibold text-charcoal">{p.name}</p>
                    <p className="text-[11px] text-ink-muted">
                      Rev {formatMoney(p.revenueMinor)}
                    </p>
                  </div>
                  <span className="font-semibold text-forest">
                    {formatMoney(p.profitMinor)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
