"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { DateRangeValue } from "./DateRangeFilter";
import type { PnlPoint } from "./FinancePerformanceChart";
import {
  FinanceDateFilter, FinanceHeader, FinancePeriod, FinanceStatus, FinanceSummary, financeField,
  financePanel, financeQuery, initialFinanceRange, useFinanceData,
} from "./FinanceUi";

const PerformanceChart = dynamic(() => import("./FinancePerformanceChart"), {
  loading: () => <p role="status" className="py-6 text-sm text-ink-muted">Loading chart…</p>,
});

const views = [
  ["byProduct", "Product"], ["byVariant", "Variant"], ["byCategory", "Category"],
  ["byCollection", "Collection"], ["byOrder", "Order"],
] as const;
type ProfitView = typeof views[number][0];
type ProfitabilityRow = {
  key?: string; label?: string; units?: number; orderNumber?: string; customerName?: string;
  netSalesMinor?: number; revenueMinor?: number; cogsMinor: number; grossProfitMinor: number; missingCostUnits: number;
};
interface PnlData {
  range: {from: string; to: string};
  summary: {
    totalRecognizedRevenueMinor: number; totalExpensesMinor: number; netProfitMinor: number;
    netProfitMarginPct: number; missingCostUnits: number; collectedCashMinor: number;
    otherIncomeMinor: number; businessOperatingExpensesMinor: number; businessInventoryPurchasesMinor: number;
    personalOperatingExpensesMinor: number; personalInventoryPurchasesMinor: number;
    unpaidCodReceivablesMinor: number; pendingCourierSettlementsMinor: number; totalSettledMinor: number;
    inventoryPurchasesMinor: number;
  };
  trend: {granularity: string; points: PnlPoint[]};
  statement: [string, number][];
  expensesByCategory: {category: string; amountMinor: number}[];
  profitability: Record<ProfitView, ProfitabilityRow[]>;
}

export function AdminPnlView({ initialRange }: { initialRange?: DateRangeValue }) {
  const [range, setRange] = useState(initialRange ?? initialFinanceRange);
  const [revision, setRevision] = useState(0);
  const [view, setView] = useState<ProfitView>("byProduct");
  const query = financeQuery(range);
  const {data,loading,error} = useFinanceData<PnlData>(`/api/admin/finance/pnl?${query}`, revision);
  const s = data?.summary;
  const profitLabel = s && s.netProfitMinor < 0 ? "Net Loss" : "Net Profit";
  const color = !s || s.netProfitMinor === 0 ? "text-charcoal" : s.netProfitMinor < 0 ? "text-destructive" : "text-bottle";
  const margin = s && !s.missingCostUnits && s.totalRecognizedRevenueMinor > 0 ? `${s.netProfitMarginPct}%` : "N/A";
  const active = data?.trend.points.filter(point=>point.hasActivity) ?? [];
  const cash = s && s.collectedCashMinor + s.otherIncomeMinor - s.businessOperatingExpensesMinor - s.businessInventoryPurchasesMinor;
  const groupLabel = ({hour:"Hourly",day:"Daily",week:"Weekly",month:"Monthly",year:"Yearly"} as Record<string,string>)[data?.trend.granularity ?? ""];

  return <div className="space-y-4 sm:space-y-5">
    <FinanceHeader title="Profit & Loss" description="See what the business earned, what it cost and what was left.">
      <FinanceDateFilter value={range} onChange={setRange} />
      <Button href={`/api/admin/exports/csv?report=pnl&${query}`} variant="outline" className="min-h-11">Export CSV</Button>
    </FinanceHeader>
    <FinancePeriod range={data?.range} />
    <FinanceSummary cards={[
      {label:"Total Income",amount:s?.totalRecognizedRevenueMinor},
      {label:"Total P&L Costs",amount:s?.totalExpensesMinor,note:s?.missingCostUnits ? "Operating and known product costs" : "Operating and product costs"},
      {label:profitLabel,amount:s ? Math.abs(s.netProfitMinor) : undefined,color,note:s?.missingCostUnits ? "Estimate · product costs missing" : s ? `Profit margin · ${margin}` : undefined},
    ]} />
    <FinanceStatus loading={loading} error={error} onRetry={()=>setRevision(value=>value+1)} />
    {data && s && <>
      {!!s.missingCostUnits && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
        Historical costs are missing for {s.missingCostUnits} {s.missingCostUnits === 1 ? "unit" : "units"}. Profit and recorded costs are provisional. <Link className="font-semibold underline" href="/admin/inventory?health=missing-cost">Review inventory costs</Link>
      </p>}
      <section className={financePanel}>
        <h2 className="text-lg font-semibold">Income vs. Costs</h2>
        {active.length === 0 ? <p className="mt-2 text-sm text-ink-muted">No income or costs recorded for this period.</p> : <>
          <p className="mt-1 text-sm text-ink-muted">{groupLabel} totals in BDT{s.missingCostUnits ? " · known costs only" : ""}</p>
          <PerformanceChart points={data.trend.points} />
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-bottle">View chart values</summary>
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full table-fixed text-left text-sm [overflow-wrap:anywhere]">
                <thead><tr><th scope="col">Period</th><th scope="col">Income</th><th scope="col">P&L costs</th></tr></thead>
                <tbody className="divide-y divide-line">{data.trend.points.map(point=><tr key={point.date}>
                  <th scope="row" className="py-2 pr-2 font-medium">{point.date.replace("T"," ")}</th>
                  <td className="pr-2">{formatMoney(point.revenueMinor)}</td><td>{formatMoney(point.expensesMinor)}{point.missingCostUnits ? " (known)" : ""}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </details>
        </>}
      </section>
      <section className={financePanel}>
        <h2 className="text-lg font-semibold">Profit Breakdown</h2>
        <dl className="mt-2 divide-y divide-line">
          {data.statement.map(([label,amount])=><Line key={label} label={label}
            value={formatMoney(amount || 0)}
            strong={label.startsWith("Net ") || label === "Gross profit"}
            color={label === "Net loss" || label === "Net profit" ? color : undefined} />)}
          <Line label="Profit margin" value={margin} />
        </dl>
      </section>
      <Fold title="Cash Flow">
        <p className="py-2 text-sm text-ink-muted">Receipts follow the original order date. Ledger items follow their transaction date.</p>
        <dl className="divide-y divide-line">
          <Line label="Order payments received" value={formatMoney(s.collectedCashMinor)} />
          <Line label="Other income" value={formatMoney(s.otherIncomeMinor)} />
          <Line label="Business-paid operating expenses" value={formatMoney(-s.businessOperatingExpensesMinor || 0)} />
          <Line label="Business-paid inventory purchases" value={formatMoney(-s.businessInventoryPurchasesMinor || 0)} />
          <Line label="Shareholder-paid expenses and inventory" value={formatMoney(s.personalOperatingExpensesMinor + s.personalInventoryPurchasesMinor)} />
          {s.totalSettledMinor === 0 && <Line label="Net business cash for the period" value={formatMoney(cash ?? 0)} strong />}
        </dl>
        {s.totalSettledMinor > 0 && <p className="py-2 text-sm text-ink-muted">Courier settlements can already include deductions. Review receipts and outflows separately for this period.</p>}
      </Fold>
      <Fold title="Pending COD Payments">
        <dl className="divide-y divide-line">
          <Line label="COD payments due" value={formatMoney(s.unpaidCodReceivablesMinor)} />
          <Line label="Courier settlements pending" value={formatMoney(s.pendingCourierSettlementsMinor)} />
          <Line label="Courier settlements received" value={formatMoney(s.totalSettledMinor)} />
        </dl>
        <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-bottle hover:underline" href="/admin/orders?outstandingCod=1">View current outstanding COD</Link>
      </Fold>
      <Fold title="Product-wise Profitability">
        <label className="my-2 flex flex-wrap items-center gap-2 text-sm">Group by<select className={`${financeField} w-auto`} value={view} onChange={event=>setView(event.target.value as ProfitView)}>
          {views.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        {!data.profitability[view].length ? <p className="py-2 text-sm text-ink-muted">No recognized product sales for this period.</p> :
          <ul className="divide-y divide-line">
            {data.profitability[view].map(row=><li key={row.key || row.orderNumber} className="grid gap-1 py-3 text-sm sm:grid-cols-2">
              <span className="font-semibold [overflow-wrap:anywhere]">{row.label || row.orderNumber}{row.units !== undefined && <span className="font-normal text-ink-muted"> · {row.units} units</span>}</span>
              <span className="flex flex-wrap gap-x-4 gap-y-1 sm:justify-end"><span>Sales {formatMoney(row.revenueMinor ?? row.netSalesMinor ?? 0)}</span><span>Profit {row.missingCostUnits ? "Incomplete" : formatMoney(row.grossProfitMinor)}</span></span>
            </li>)}
          </ul>}
      </Fold>
      <Fold title="Detailed Financial Breakdown">
        <p className="py-2 text-sm text-ink-muted">Orders follow their original order date. Other income and expenses follow their transaction date.</p>
        <dl className="divide-y divide-line">
          <Line label="Inventory purchases tracked separately" value={formatMoney(s.inventoryPurchasesMinor)} />
          {data.expensesByCategory.map(row=><Line key={row.category} label={row.category} value={formatMoney(row.amountMinor)} />)}
        </dl>
        <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-bottle hover:underline" href={`/api/admin/exports/csv?report=profit&${query}`}>Export order profitability CSV</Link>
      </Fold>
    </>}
  </div>;
}

function Fold({title,children}: {title:string;children:ReactNode}) {
  return <details className={`${financePanel} py-1 sm:py-1`}>
    <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">{title}</summary>
    <div className="border-t border-line pb-3">{children}</div>
  </details>;
}

function Line({label,value,strong=false,color}: {label:string;value:string;strong?:boolean;color?:string}) {
  return <div className={`grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] gap-3 py-2 text-sm ${strong ? "font-bold" : ""}`}>
    <dt>{label}</dt><dd className={`text-right font-semibold tabular-nums [overflow-wrap:anywhere] ${color || ""}`}>{value}</dd>
  </div>;
}
