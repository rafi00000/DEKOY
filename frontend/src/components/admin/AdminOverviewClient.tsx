"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, ChevronDown, CircleCheck, Package, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { DatePreset } from "@/components/admin/DateRangeFilter";
import type { PerformanceTrend } from "@/components/admin/AdminBusinessChart";
import { formatMoney } from "@/lib/money";

const BusinessChart = dynamic(() => import("@/components/admin/AdminBusinessChart"), {
  loading: () => <div className="h-[275px] rounded-xl bg-ivory motion-safe:animate-pulse" role="status" aria-label="Loading chart" />,
});

const orderStatuses = [
  ["pending", "Pending"], ["confirmed", "Confirmed"], ["shipped", "Shipped"],
  ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["returned", "Returned"],
] as const;

const dateOptions: Array<[DatePreset, string]> = [
  ["today", "Today"], ["15d", "Last 15 Days"], ["30d", "Last 30 Days"],
  ["90d", "Last 3 Months"], ["custom", "Custom Range"],
];

const alertLinks = [
  ["pendingOrders", "Pending orders", "/admin/orders?group=pending"],
  ["awaitingShipment", "Orders awaiting shipment", "/admin/orders?group=confirmed"],
  ["outstandingCod", "Outstanding COD payments", "/admin/orders?outstandingCod=1"],
  ["pendingReturns", "Pending returns", "/admin/returns?status=open"],
  ["lowStock", "Low-stock products", "/admin/inventory?health=low"],
  ["outOfStock", "Products with out-of-stock variants", "/admin/inventory?health=out"],
  ["missingProductCosts", "Products missing purchase costs", "/admin/inventory?health=missing-cost"],
] as const;

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka",
});
const countFormat = new Intl.NumberFormat("en-BD");
const panel = "min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-5";
const pageLink = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-bottle hover:underline";
const dateField = "min-h-11 min-w-0 rounded-xl border border-line-strong bg-surface px-2.5 text-sm text-charcoal";

interface RecentOrder {
  id: string;
  orderNumber: string;
  status: string;
  customerName: string;
  totalMinor: number;
  createdAt: string;
}

export interface OverviewPayload {
  range: { preset: DatePreset; from: string; to: string; timezone: string };
  summary: {
    totalOrders: number;
    orderStatusCounts: Record<typeof orderStatuses[number][0], number>;
    grossSalesMinor: number;
    discountsMinor: number;
    productRefundsMinor: number;
    netSalesRevenueMinor: number;
    cogsMinor: number;
    missingCostUnits: number;
    recognizedShippingMinor: number;
    orderSalesMinor: number;
    otherIncomeMinor: number;
    operatingExpensesMinor: number;
    totalExpensesMinor: number;
    netProfitMinor: number;
    collectedCashMinor: number;
    paymentDueMinor: number;
  };
  alerts: Record<typeof alertLinks[number][0], number>;
  trend: PerformanceTrend;
  bestSellingProducts: Array<{
    id: string;
    productName: string;
    image: string;
    unitsSold: number;
    revenueMinor: number;
  }>;
  recentOrders: RecentOrder[];
}

export function AdminOverviewClient({ initialData }: { initialData: OverviewPayload }) {
  const [data, setData] = useState(initialData);
  const [preset, setPreset] = useState(initialData.range.preset);
  const [from, setFrom] = useState(initialData.range.from);
  const [to, setTo] = useState(initialData.range.to);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  async function loadRange(next: DatePreset) {
    activeRequest.current?.abort();
    const request = new AbortController();
    activeRequest.current = request;
    setError("");
    setLoading(true);
    const params = new URLSearchParams({ preset: next });
    if (next === "custom") {
      params.set("from", from);
      params.set("to", to);
    }
    try {
      const response = await fetch(`/api/admin/overview?${params}`, {
        cache: "no-store", signal: request.signal,
      });
      if (!response.ok) throw new Error("Overview refresh failed");
      const nextData: OverviewPayload = await response.json();
      if (request.signal.aborted) return;
      setData(nextData);
      setFrom(nextData.range.from);
      setTo(nextData.range.to);
    } catch {
      if (!request.signal.aborted) setError("Could not load that date range. The previous figures are still displayed.");
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }

  function changePreset(next: DatePreset) {
    setPreset(next);
    if (next === "custom") {
      activeRequest.current?.abort();
      setLoading(false);
      setError("");
    } else {
      void loadRange(next);
    }
  }

  function applyCustomRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!from || !to || from > to) {
      setError("Choose a start date on or before the end date.");
      return;
    }
    void loadRange("custom");
  }

  const summary = data.summary;
  const availableAlerts = alertLinks.filter(([key]) => data.alerts[key] > 0);
  const profitColor = summary.netProfitMinor < 0 ? "text-destructive" : summary.netProfitMinor > 0 ? "text-bottle" : "text-charcoal";
  const rangeLabel = data.range.from === data.range.to
    ? dateFormat.format(new Date(data.range.from))
    : `${dateFormat.format(new Date(data.range.from))} – ${dateFormat.format(new Date(data.range.to))}`;
  const periodQuery = new URLSearchParams({ preset: "custom", from: data.range.from, to: data.range.to });

  return (
    <div className="space-y-4 sm:space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <h1 className="section-heading text-[26px] font-bold sm:text-[30px]">Business Overview</h1>
          <p className="mt-1 text-sm text-ink-muted">{rangeLabel} <span className="whitespace-nowrap">· Dhaka time</span></p>
        </div>
        <form onSubmit={applyCustomRange} className="flex w-full max-w-full flex-wrap items-end gap-2 sm:w-auto sm:justify-end">
          <label className="relative block w-full sm:w-44">
            <span className="sr-only">Date range</span>
            <select value={preset} onChange={(event) => changePreset(event.target.value as DatePreset)}
              className={`${dateField} w-full appearance-none pr-8 font-semibold`}>
              {dateOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3.5 size-4 text-ink-muted" />
          </label>
          {preset === "custom" && (
            <div className="grid w-full grid-cols-2 gap-2 min-[560px]:flex min-[560px]:w-auto min-[560px]:items-end">
              <label className="grid min-w-0 gap-1 text-[13px] font-medium text-ink-muted">
                Start date
                <input type="date" required value={from} onChange={(event) => setFrom(event.target.value)}
                  min="1900-01-01" max="9999-12-31" className={`${dateField} w-full`} />
              </label>
              <label className="grid min-w-0 gap-1 text-[13px] font-medium text-ink-muted">
                End date
                <input type="date" required value={to} onChange={(event) => setTo(event.target.value)}
                  min="1900-01-01" max="9999-12-31" className={`${dateField} w-full`} />
              </label>
              <button type="submit" disabled={loading} className="col-span-2 min-h-11 rounded-xl bg-bottle px-4 text-sm font-semibold text-white disabled:opacity-65">Apply</button>
            </div>
          )}
        </form>
      </header>

      {loading && <p role="status" className="text-sm text-ink-muted">Updating date range…</p>}
      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      <div aria-busy={loading} className="space-y-4 sm:space-y-5">
        <section aria-label="Business totals">
          <dl className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <Kpi label="Total Sales" value={formatMoney(summary.orderSalesMinor)} note="Delivered sales after refunds" />
            <Kpi label="Total Expenses" value={formatMoney(summary.totalExpensesMinor)}
              note={summary.missingCostUnits ? "Operating and known product costs" : "Operating and product costs"} />
            <Kpi label="Net Profit / Loss" value={formatMoney(summary.netProfitMinor)}
              note={summary.missingCostUnits ? "Estimate · costs missing" : "After all recorded costs"} color={profitColor} />
            <Kpi label="Total Orders" value={countFormat.format(summary.totalOrders)} note="Orders placed in this period" />
          </dl>
          <details className="group mt-2 rounded-xl border border-line bg-surface px-3.5 sm:px-5">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-bottle">
              Profit breakdown <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
            </summary>
            <dl className="divide-y divide-line pb-2 text-sm tabular-nums">
              <BreakdownRow label="Product sales before discounts and refunds" amount={summary.grossSalesMinor} />
              <BreakdownRow label="Discounts" amount={-summary.discountsMinor} />
              <BreakdownRow label="Product refunds" amount={-summary.productRefundsMinor} />
              <BreakdownRow label="Net product sales" amount={summary.netSalesRevenueMinor} />
              <BreakdownRow label="Delivery income after refunds" amount={summary.recognizedShippingMinor} />
              <BreakdownRow label="Other income" amount={summary.otherIncomeMinor} />
              <BreakdownRow label="Known product costs" amount={-summary.cogsMinor} />
              <BreakdownRow label="Operating expenses" amount={-summary.operatingExpensesMinor} />
              <BreakdownRow label={summary.missingCostUnits ? "Estimated net profit / loss" : "Net profit / loss"}
                amount={summary.netProfitMinor} color={profitColor} />
            </dl>
            <p className="pb-3 text-sm text-ink-muted">Sales, refunds and payments follow the original order date. Other income and operating expenses follow their transaction date.</p>
          </details>
          {summary.missingCostUnits > 0 && (
            <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 text-sm text-amber-950 sm:px-5">
              <Link className="inline-flex min-h-11 items-center gap-2 py-2 font-semibold underline-offset-4 hover:underline" href={`/admin/finance/pnl?${periodQuery}`}>
                Profit is incomplete. {countFormat.format(summary.missingCostUnits)} {summary.missingCostUnits === 1 ? "unit is" : "units are"} missing a recorded purchase cost.
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            </div>
          )}
        </section>

        <section aria-labelledby="overview-status" className={panel}>
          <h2 id="overview-status" className="font-semibold sm:text-lg">Order Status</h2>
          <ul className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6 sm:gap-2.5">
            {orderStatuses.map(([key, label]) => (
              <li key={key} className="min-w-0">
                <Link prefetch={false} href={`/admin/orders?group=${key}&${periodQuery}`}
                  className="flex min-h-14 flex-col justify-center gap-0.5 rounded-xl border border-transparent bg-ivory px-1.5 py-2 text-center hover:border-bottle/30 hover:bg-sage/50 sm:px-2">
                  <span className="text-lg font-bold leading-tight tabular-nums text-charcoal">{countFormat.format(summary.orderStatusCounts[key])}</span>
                  <span className="text-[13px] font-medium text-ink-muted">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)]">
          <section aria-labelledby="overview-performance" className={panel}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
              <h2 id="overview-performance" className="font-semibold sm:text-lg">Business Performance</h2>
              <Link href={`/admin/analytics?${periodQuery}`} className={pageLink}>Analytics <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
            </div>
            <BusinessChart trend={data.trend} />
          </section>

          <div className="grid min-w-0 gap-4 sm:gap-5">
            <section aria-labelledby="overview-attention" className={panel}>
              <h2 id="overview-attention" className="font-semibold sm:text-lg">Needs Attention</h2>
              <p className="mt-0.5 text-[13px] text-ink-muted">Current alerts across all dates</p>
              {availableAlerts.length ? (
                <ul className="mt-2 divide-y divide-line">
                  {availableAlerts.map(([key, label, href]) => (
                    <li key={key}>
                      <Link prefetch={false} href={href} className="flex min-h-11 items-center gap-2.5 py-2 text-sm font-medium hover:text-bottle hover:underline">
                        <span className="min-w-6 shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-center text-[13px] font-semibold tabular-nums text-amber-950">{countFormat.format(data.alerts[key])}</span>
                        <span className="flex-1">{label}</span>
                        <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-ink-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 flex items-center gap-2 text-sm text-bottle"><CircleCheck aria-hidden="true" className="size-4" />You&apos;re all caught up.</p>
              )}
            </section>

            <section aria-labelledby="overview-payments" className={panel}>
              <h2 id="overview-payments" className="font-semibold sm:text-lg">Payment Summary</h2>
              <dl className="mt-2 divide-y divide-line text-sm tabular-nums">
                <BreakdownRow label="Payment Received" amount={summary.collectedCashMinor} color="text-bottle" />
                <BreakdownRow label="Payment Due" amount={summary.paymentDueMinor} />
              </dl>
            </section>
          </div>
        </div>

        <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(19rem,1fr)]">
          <section aria-labelledby="overview-recent" className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h2 id="overview-recent" className="font-semibold sm:text-lg">Recent Orders</h2>
              <Link href="/admin/orders" className={pageLink}>View all orders <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
            </div>
            {data.recentOrders.length ? <RecentOrders orders={data.recentOrders} />
              : <p className="mt-2 text-sm text-ink-muted">No orders in this period.</p>}
          </section>

          <section aria-labelledby="overview-best-selling" className={panel}>
            <h2 id="overview-best-selling" className="font-semibold sm:text-lg">Best-Selling Products</h2>
            {data.bestSellingProducts.length ? (
              <ul className="mt-2 divide-y divide-line">
                {data.bestSellingProducts.map((product) => (
                  <li key={product.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-2 sm:gap-3">
                    {product.image ? (
                      <Image src={product.image} alt="" width={44} height={44} className="size-11 rounded-lg bg-ivory object-cover" />
                    ) : (
                      <span className="grid size-11 place-items-center rounded-lg bg-ivory text-ink-muted"><Package aria-hidden="true" className="size-4" /></span>
                    )}
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <p className="text-sm font-semibold">{product.productName}</p>
                      <p className="text-[13px] text-ink-muted">{countFormat.format(product.unitsSold)} {product.unitsSold === 1 ? "unit" : "units"} sold</p>
                    </div>
                    <span className="max-w-28 text-right text-sm font-semibold tabular-nums [overflow-wrap:anywhere]">{formatMoney(product.revenueMinor)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-ink-muted">No delivered product sales after returns in this period.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, note, color = "text-charcoal" }: { label: string; value: string; note: string; color?: string }) {
  return (
    <div className={`${panel} !px-2.5 sm:!px-5`}>
      <dt className="text-[13px] font-semibold text-ink-muted sm:text-sm">{label}</dt>
      <dd className={`mt-1 text-[clamp(1.25rem,5vw,1.875rem)] leading-tight font-bold tracking-tight tabular-nums [overflow-wrap:anywhere] ${color}`}>{value}</dd>
      <dd className="mt-1 text-[13px] leading-snug text-ink-muted">{note}</dd>
    </div>
  );
}

function BreakdownRow({ label, amount, color }: { label: string; amount: number; color?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] gap-3 py-2">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={`text-right font-semibold [overflow-wrap:anywhere] ${color || "text-charcoal"}`}>{formatMoney(amount || 0)}</dd>
    </div>
  );
}

function orderLink(order: RecentOrder) {
  return `/admin/orders?order=${encodeURIComponent(order.id)}`;
}

function OrderStatus({ status }: { status: string }) {
  return (
    <Badge variant={status === "delivered" ? "default" : ["cancelled", "returned", "returned_to_origin", "delivery_failed"].includes(status) ? "destructive" : "sage"}
      className="text-xs capitalize leading-tight">
      {status.replace(/_/g, " ")}
    </Badge>
  );
}

function RecentOrders({ orders }: { orders: RecentOrder[] }) {
  return (
    <>
      <table className="mt-1 hidden w-full table-fixed text-left text-sm md:table">
        <thead className="border-b border-line text-[13px] text-ink-muted">
          <tr>
            <th scope="col" className="w-[21%] py-2">Order</th>
            <th scope="col" className="w-[25%] py-2">Customer</th>
            <th scope="col" className="w-[19%] py-2">Date</th>
            <th scope="col" className="w-[16%] py-2 pr-2 text-right">Total</th>
            <th scope="col" className="w-[19%] py-2 pl-2">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {orders.map((order) => (
            <tr key={order.id} className="hover:bg-ivory [&>td]:pr-2 [&>td]:[overflow-wrap:anywhere]">
              <td><Link prefetch={false} href={orderLink(order)} className={pageLink}>{order.orderNumber}</Link></td>
              <td className="py-2">{order.customerName}</td>
              <td className="py-2 text-ink-muted">{dateFormat.format(new Date(order.createdAt))}</td>
              <td className="text-right font-semibold tabular-nums">{formatMoney(order.totalMinor)}</td>
              <td className="py-2 pl-2"><OrderStatus status={order.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-1 grid gap-2 md:hidden">
        {orders.map((order) => (
          <li key={order.id}>
            <Link prefetch={false} href={orderLink(order)} className="grid gap-1.5 rounded-xl border border-line px-3 py-2.5 text-sm hover:bg-ivory">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-bottle [overflow-wrap:anywhere]">
                  <ShoppingBag aria-hidden="true" className="size-3.5 shrink-0" /> {order.orderNumber}
                </span>
                <OrderStatus status={order.status} />
              </div>
              <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p>{order.customerName}</p>
                  <time className="text-[13px] text-ink-muted" dateTime={order.createdAt}>{dateFormat.format(new Date(order.createdAt))}</time>
                </div>
                <span className="font-semibold tabular-nums [overflow-wrap:anywhere]">{formatMoney(order.totalMinor)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
