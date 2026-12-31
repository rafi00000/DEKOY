"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Clock,
  Package,
  Percent,
  Plus,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import {
  DateRangeFilter,
  type DatePreset,
  type DateRangeValue,
} from "@/components/admin/DateRangeFilter";
import { LoadingSpinner } from "@/components/motion/LoadingSpinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";

export interface OverviewPayload {
  range: {
    preset: DatePreset;
    from: string;
    to: string;
    timezone: string;
  };
  summary: {
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    returnedOrders: number;
    grossSalesMinor: number;
    discountsMinor: number;
    productRefundsMinor: number;
    netSalesRevenueMinor: number;
    cogsMinor: number;
    grossProfitMinor: number;
    grossProfitMarginPct: number;
    recognizedShippingMinor: number;
    otherIncomeMinor: number;
    operatingExpensesMinor: number;
    inventoryPurchasesMinor: number;
    totalRecognizedRevenueMinor: number;
    netProfitMinor: number;
    netProfitMarginPct: number;
    averageOrderValueMinor: number;
    unpaidCodReceivablesMinor: number;
    collectedCashMinor: number;
  };
  counts: {
    activeProducts: number;
    publishedSlides: number;
    lowStockCount: number;
  };
  lowStockProducts: Array<{
    id: string;
    name: string;
    slug: string;
    categoryName: string;
    totalStock: number;
    lowVariantCount: number;
    lowestStock: number;
  }>;
  bestSellingProducts: Array<{
    productName: string;
    productSlug: string;
    unitsSold: number;
    revenueMinor: number;
    profitMinor: number;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    customerName: string;
    city: string;
    totalMinor: number;
    createdAt: string;
  }>;
  dailyTrend: Array<{
    date: string;
    revenue: number;
    netProfit: number;
    expenses: number;
    orders: number;
  }>;
}

export function AdminOverviewClient({
  initialData,
}: {
  initialData: OverviewPayload;
}) {
  const [data, setData] = useState<OverviewPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [range, setRange] = useState<DateRangeValue>({
    preset: initialData.range.preset,
    from: initialData.range.from,
    to: initialData.range.to,
  });

  const handleRangeChange = async (next: DateRangeValue) => {
    setRange(next);
    if (next.preset === "custom" && (!next.from || !next.to)) return;

    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ preset: next.preset });
      if (next.preset === "custom") {
        params.set("from", next.from);
        params.set("to", next.to);
      }
      const res = await fetch(`/api/admin/overview?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load business overview");
      const json = (await res.json()) as OverviewPayload;
      setData(json);
    } catch {
      setError("Could not refresh metrics. Check backend connection.");
    } finally {
      setLoading(false);
    }
  };

  const s = data.summary;

  return (
    <div className="space-y-7">
      {/* Header & Global Date Filter */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="section-heading text-3xl sm:text-4xl">Business Overview</h1>
          <p className="mt-1 text-xs text-ink-muted sm:text-sm">
            {data.range.from} to {data.range.to} · {data.range.timezone} · BDT (৳)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DateRangeFilter
            value={range}
            onChange={handleRangeChange}
            loading={loading}
          />
          {loading && (
            <LoadingSpinner
              size="sm"
              label="Refreshing business metrics"
              className="text-bottle"
            />
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive"
        >
          {error}
        </div>
      )}

      {/* Executive Deep Forest Profit & Revenue Strip */}
      <section className="on-forest grid gap-6 rounded-3xl p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <p className="eyebrow text-ivory/75">Net Sales Revenue (Delivered)</p>
          <p className="mt-2 text-4xl font-bold tracking-tight text-ivory sm:text-5xl">
            {formatMoney(s.netSalesRevenueMinor)}
          </p>
          <p className="mt-2 text-xs text-ivory/75">
            Gross Sales {formatMoney(s.grossSalesMinor)} − Discounts{" "}
            {formatMoney(s.discountsMinor)} − Refunds {formatMoney(s.productRefundsMinor)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-7">
          <div className="rounded-2xl bg-forest-elevated p-4">
            <p className="text-[11px] font-medium text-ivory/70">Net Profit</p>
            <p className="mt-1.5 text-xl font-bold text-ivory">
              {formatMoney(s.netProfitMinor)}
            </p>
            <p className="mt-1 text-[11px] text-sage">
              {s.netProfitMarginPct}% margin
            </p>
          </div>
          <div className="rounded-2xl bg-forest-elevated p-4">
            <p className="text-[11px] font-medium text-ivory/70">Gross Profit</p>
            <p className="mt-1.5 text-xl font-bold text-ivory">
              {formatMoney(s.grossProfitMinor)}
            </p>
            <p className="mt-1 text-[11px] text-sage">
              {s.grossProfitMarginPct}% margin
            </p>
          </div>
          <div className="col-span-2 rounded-2xl bg-forest-elevated p-4 sm:col-span-1">
            <p className="text-[11px] font-medium text-ivory/70">COD Cash vs Receivable</p>
            <p className="mt-1.5 text-sm font-bold text-ivory">
              Paid: {formatMoney(s.collectedCashMinor)}
            </p>
            <p className="mt-1 text-[11px] text-ivory/75">
              Unpaid COD: {formatMoney(s.unpaidCodReceivablesMinor)}
            </p>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid (Orders & Financial Breakdown) */}
      <section className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label="Total Orders"
          value={String(s.totalOrders)}
          sub={`AOV ${formatMoney(s.averageOrderValueMinor)}`}
          icon={<ShoppingBag className="size-4 text-bottle" />}
        />
        <KpiCard
          label="Completed (Delivered)"
          value={String(s.completedOrders)}
          sub="Sales recognition basis"
          icon={<CheckCircle2 className="size-4 text-[#0F7652]" />}
        />
        <KpiCard
          label="Pending & Active"
          value={String(s.pendingOrders)}
          sub="Excluded from sales"
          icon={<Clock className="size-4 text-ink-muted" />}
        />
        <KpiCard
          label="Cancelled & Returned"
          value={`${s.cancelledOrders} / ${s.returnedOrders}`}
          sub="Cancelled / Returned"
          icon={<XCircle className="size-4 text-destructive" />}
        />
        <KpiCard
          label="Cost of Goods (COGS)"
          value={formatMoney(s.cogsMinor)}
          sub="Historical unit cost"
          icon={<Package className="size-4 text-ink-muted" />}
        />
        <KpiCard
          label="Operating Expenses"
          value={formatMoney(s.operatingExpensesMinor)}
          sub="Excludes inventory buys"
          icon={<TrendingDown className="size-4 text-destructive" />}
        />
        <KpiCard
          label="Gross / Net Margin"
          value={`${s.grossProfitMarginPct}% / ${s.netProfitMarginPct}%`}
          sub="Profitability ratios"
          icon={<Percent className="size-4 text-bottle" />}
        />
        <KpiCard
          label="Low-Stock Products"
          value={String(data.counts.lowStockCount)}
          sub={`${data.counts.activeProducts} active products`}
          icon={<AlertTriangle className="size-4 text-[#9A6700]" />}
        />
      </section>

      {/* Revenue vs Net Profit Trend Chart + Low-Stock Watch */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-charcoal">
                Revenue vs. Net Profit Trend
              </h2>
              <p className="text-xs text-ink-muted">
                Daily recognized revenue & net profit in BDT (৳)
              </p>
            </div>
            <Button href="/admin/analytics" variant="brand-outline" size="pill-sm">
              Full Analytics
              <ArrowUpRight className="size-3.5" />
            </Button>
          </div>

          {data.dailyTrend.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl bg-ivory text-center p-6">
              <TrendingUp className="size-6 text-ink-muted/60" />
              <p className="mt-2 text-sm font-semibold text-charcoal">
                No transactions in selected date range
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Once orders are delivered or expenses recorded, real trends appear here.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(32,40,35,0.08)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#525E57" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#525E57" }} />
                  <Tooltip
                    formatter={(val) => `৳${Number(val ?? 0).toLocaleString()}`}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid rgba(32,40,35,0.12)",
                      fontSize: "12px",
                    }}
                  />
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
                    fill="#006A4E"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Low Stock Alert Card */}
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-charcoal">Low-Stock Alerts</h2>
            <Link
              href="/admin/inventory"
              className="text-xs font-semibold text-bottle hover:underline"
            >
              Inventory
            </Link>
          </div>

          {data.lowStockProducts.length === 0 ? (
            <p className="mt-6 text-xs text-ink-muted">
              All active product variants are above threshold.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {data.lowStockProducts.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-charcoal">{item.name}</p>
                    <p className="text-ink-muted">
                      {item.categoryName} · {item.lowVariantCount} low variant(s)
                    </p>
                  </div>
                  <Badge variant={item.lowestStock === 0 ? "destructive" : "sand"}>
                    {item.lowestStock === 0 ? "Out" : `${item.lowestStock} left`}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Best-Selling Products & Recent Orders */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-charcoal">
              Best-Selling Products
            </h2>
            <Button href="/admin/products" variant="ghost" size="pill-sm">
              <Plus className="size-3.5" />
              Products
            </Button>
          </div>

          {data.bestSellingProducts.length === 0 ? (
            <p className="mt-5 text-xs text-ink-muted">
              No delivered product sales in this period yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {data.bestSellingProducts.map((p) => (
                <li
                  key={p.productSlug}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-charcoal">
                      {p.productName}
                    </p>
                    <p className="text-ink-muted">{p.unitsSold} units sold</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-charcoal">
                      {formatMoney(p.revenueMinor)}
                    </p>
                    <p className="text-[11px] text-[#0F7652]">
                      Profit {formatMoney(p.profitMinor)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-charcoal">Recent Orders</h2>
            <Link
              href="/admin/orders"
              className="text-xs font-semibold text-bottle hover:underline"
            >
              View all orders
            </Link>
          </div>

          {data.recentOrders.length === 0 ? (
            <div className="mt-6 flex items-center gap-3 rounded-xl bg-ivory p-4 text-xs text-ink-muted">
              <Banknote className="size-4 text-bottle" />
              <span>No orders recorded in this date range.</span>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {data.recentOrders.map((o) => (
                <li key={o.id} className="flex items-center justify-between py-3 text-xs sm:text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-charcoal">{o.orderNumber}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {o.customerName} · {o.city}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <Badge
                      variant={
                        o.status === "cancelled" || o.status === "returned"
                          ? "destructive"
                          : o.status === "delivered"
                            ? "default"
                            : "sage"
                      }
                    >
                      {o.status}
                    </Badge>
                    <span className="font-semibold text-charcoal">
                      {formatMoney(o.totalMinor)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
        <span className="truncate">{label}</span>
        {icon}
      </div>
      <p className="mt-3 text-xl font-bold text-charcoal sm:text-2xl">{value}</p>
      <p className="mt-1 truncate text-[11px] text-ink-muted">{sub}</p>
    </div>
  );
}
