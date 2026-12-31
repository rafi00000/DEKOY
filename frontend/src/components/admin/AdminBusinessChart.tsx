"use client";

import { memo, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { formatMoney } from "@/lib/money";

export interface PerformancePoint {
  date: string;
  salesMinor: number;
  expensesMinor: number;
  netProfitMinor: number;
  missingCostUnits: number;
  hasActivity: boolean;
}

export interface PerformanceTrend {
  granularity: "hour" | "day" | "week" | "month" | "year";
  points: PerformancePoint[];
}

const GREEN = "#006A4E";
const AMBER = "#B88742";
const RED = "#A52B22";
const tickFormat = new Intl.NumberFormat("en-BD", { notation: "compact", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthDate = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

function dateLabel(date: string, granularity: PerformanceTrend["granularity"]) {
  if (granularity === "year") return date;
  if (granularity === "hour") return date.slice(11);
  if (granularity === "month") return monthDate.format(new Date(date + "-01"));
  return shortDate.format(new Date(date));
}

function periodLabel(date: string, granularity: PerformanceTrend["granularity"]) {
  if (granularity === "week") return `Week of ${date}`;
  if (granularity === "hour") return `${date.slice(0, 10)} at ${date.slice(11)}`;
  return date;
}

type LinePoint = { x: number | null; y: number | null; value?: number | null };

function ProfitLine({ points = [] }: { points?: readonly LinePoint[] }) {
  const segments = [];
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    if (start.x == null || start.y == null || end.x == null || end.y == null) continue;
    const a = start.value ?? 0;
    const b = end.value ?? 0;
    const color = (value: number) => value < 0 ? RED : GREEN;
    const crossesZero = a * b < 0;
    const weight = crossesZero ? a / (a - b) : 1;
    const x = start.x + (end.x - start.x) * weight;
    const y = start.y + (end.y - start.y) * weight;

    segments.push(
      <path key={`${index}-start`} d={`M${start.x},${start.y} L${x},${y}`} stroke={color(a || b)} />,
    );
    if (crossesZero) {
      segments.push(
        <path key={`${index}-end`} d={`M${x},${y} L${end.x},${end.y}`} stroke={color(b)} />,
      );
    }
  }
  return <g fill="none" strokeWidth={2.5} strokeLinecap="round" aria-hidden="true">{segments}</g>;
}

function ProfitDot({ cx, cy, payload }: { cx?: number; cy?: number; payload?: { profit: number | null } }) {
  if (cx == null || cy == null || payload?.profit == null) return null;
  return <circle cx={cx} cy={cy} r={3} fill={payload.profit < 0 ? RED : GREEN} stroke="white" />;
}

function AdminBusinessChart({ trend }: { trend: PerformanceTrend }) {
  const [mode, setMode] = useState<"sales" | "profit">("sales");
  const [tooltipTrigger, setTooltipTrigger] = useState<"hover" | "click">("hover");
  const labelId = useId();
  const { granularity, points } = trend;
  const data = points.map((point) => ({ ...point, profit: point.missingCostUnits ? null : point.netProfitMinor }));
  const hasActivity = points.some((point) => point.hasActivity);
  const hasMissingCost = points.some((point) => point.missingCostUnits > 0);
  const hasProfit = data.some((point) => point.profit !== null && point.hasActivity);
  const showChart = hasActivity && points.length > 1 && (mode === "sales" || hasProfit);
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="#E4E7E2" strokeDasharray="3 4" />
      <XAxis
        dataKey="date" tickFormatter={(date) => dateLabel(date, granularity)}
        tick={{ fontSize: 12, fill: "#525E57" }} minTickGap={20} tickMargin={8} tickLine={false} axisLine={false}
      />
      <YAxis
        width={59} domain={([minimum, maximum]) => [Math.min(0, minimum), Math.max(0, maximum) || (minimum === 0 ? 100 : 0)]}
        tickFormatter={(value) => `৳${tickFormat.format(value / 100)}`}
        tick={{ fontSize: 12, fill: "#525E57" }} tickLine={false} axisLine={false} tickCount={5}
      />
      <Tooltip
        trigger={tooltipTrigger}
        formatter={(value) => formatMoney(Number(value))}
        labelFormatter={(label) => periodLabel(String(label), granularity)}
        contentStyle={{ borderRadius: 12, borderColor: "#DCE7DD", fontSize: 13 }}
      />
      <ReferenceLine y={0} stroke="#7C8B81" />
    </>
  );

  return (
    <div className="min-w-0">
      <div aria-label="Performance view" role="group" className="inline-flex max-w-full rounded-xl border border-line bg-ivory p-0.5">
        {([["sales", "Sales & Expenses"], ["profit", "Profit Trend"]] as const).map(([key, label]) => (
          <button
            key={key} type="button" aria-pressed={mode === key}
            onClick={() => setMode(key)}
            className="min-h-11 rounded-[10px] px-2.5 text-[13px] font-semibold text-ink-muted aria-pressed:bg-bottle aria-pressed:text-white sm:px-4"
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "profit" && hasMissingCost && (
        <p className="mt-3 text-sm text-amber-900">Profit is unavailable for periods with missing product costs.</p>
      )}
      {showChart ? (
        <figure className="mt-3" aria-labelledby={labelId}>
          <figcaption id={labelId} className="mb-2 flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-ink-muted">
            {mode === "sales" ? <><Legend color={GREEN}>Sales</Legend><Legend color={AMBER}>Expenses</Legend></>
              : <><Legend color={GREEN}>Profit</Legend><Legend color={RED}>Loss</Legend></>}
          </figcaption>
          <div className="h-[245px] min-w-0 sm:h-[280px]"
            onPointerDownCapture={(event) => setTooltipTrigger(event.pointerType === "touch" ? "click" : "hover")}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              {mode === "sales" ? (
                <BarChart data={data} margin={{ top: 8, right: 8, bottom: 2, left: 0 }} accessibilityLayer>
                  {axes}
                  <Bar dataKey="salesMinor" name="Sales" fill={GREEN} maxBarSize={24} isAnimationActive={false} />
                  <Bar dataKey="expensesMinor" name="Expenses" fill={AMBER} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              ) : (
                <LineChart data={data} margin={{ top: 8, right: 10, bottom: 2, left: 0 }} accessibilityLayer>
                  {axes}
                  <Line dataKey="profit" name="Profit / Loss" type="linear" stroke={GREEN}
                    shape={<ProfitLine />} dot={<ProfitDot />} activeDot={<ProfitDot />} isAnimationActive={false} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </figure>
      ) : (
        <p className="mt-3 rounded-xl bg-ivory p-3 text-sm text-ink-muted">
          {!hasActivity ? "No sales, expenses or other income recorded in this period."
            : mode === "profit" && !hasProfit ? "There are no complete profit figures for this period."
              : "This range has one reporting period. The values are available below."}
        </p>
      )}
      {hasActivity && (
        <details className="group mt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-bottle">
            View chart values
            <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
          </summary>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full table-fixed text-left text-[13px] tabular-nums">
              <thead className="sticky top-0 bg-surface text-ink-muted">
                <tr>
                  <th className="py-2" scope="col">Period</th>
                  {mode === "sales" ? <><th scope="col">Sales</th><th scope="col">Expenses</th></>
                    : <th scope="col">Profit / Loss</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.map((point) => (
                  <tr key={point.date} className="[overflow-wrap:anywhere]">
                    <th className="py-2 pr-2 font-medium" scope="row">{periodLabel(point.date, granularity)}</th>
                    {mode === "sales" ? <><td className="pr-2">{formatMoney(point.salesMinor)}</td><td>{formatMoney(point.expensesMinor)}</td></>
                      : <td>{point.profit === null ? "Unavailable" : formatMoney(point.profit)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

export default memo(AdminBusinessChart);

function Legend({ color, children }: { color: string; children: string }) {
  return <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: color }} />{children}</span>;
}
