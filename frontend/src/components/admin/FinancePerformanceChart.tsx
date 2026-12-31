"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/lib/money";

export type PnlPoint = { date: string; revenueMinor: number; expensesMinor: number; missingCostUnits: number; hasActivity: boolean };
const axisNumber = new Intl.NumberFormat("en-BD", { notation: "compact", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default function FinancePerformanceChart({ points }: {points: PnlPoint[]}) {
  const tick = (value: string) => value.length < 10 ? value : value.includes("T") ? value.slice(11) : shortDate.format(new Date(value));
  return <div className="h-64 min-w-0 sm:h-72">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={points} accessibilityLayer margin={{top:8,right:10,left:0,bottom:0}}>
        <CartesianGrid vertical={false} strokeDasharray="3 4" />
        <XAxis dataKey="date" minTickGap={20} tickFormatter={tick} tick={{fontSize:12}} />
        <YAxis width={60} tickFormatter={value=>`৳${axisNumber.format(Number(value)/100)}`} tick={{fontSize:12}} />
        <Tooltip formatter={value=>formatMoney(Number(value))} />
        <Legend />
        <Bar dataKey="revenueMinor" name="Income" fill="#006A4E" maxBarSize={32} isAnimationActive={false} />
        <Bar dataKey="expensesMinor" name="P&L costs" fill="#A77737" maxBarSize={32} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  </div>;
}
