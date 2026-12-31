"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { DatePreset, DateRangeValue } from "./DateRangeFilter";
import { formatMoney } from "@/lib/money";

export const financePanel = "min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5";
export const financeField = "min-h-11 w-full min-w-0 rounded-xl border border-line-strong bg-surface px-3 text-sm";
export const financeDialog = "max-h-[calc(100dvh-2rem)] overflow-y-auto motion-reduce:animate-none";
const dhakaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" });
const dhakaDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", year: "numeric", month: "short", day: "numeric" });

export function financeDate(value: string) {
  return dhakaDate.format(new Date(value));
}

export function financeDay(value = new Date()) {
  return dhakaDay.format(value);
}

export function initialFinanceRange(): DateRangeValue {
  const today = financeDay();
  return { preset: "30d", from: today, to: today };
}

export function financeQuery(range: DateRangeValue) {
  const query = new URLSearchParams({ preset: range.preset });
  if (range.preset === "custom") {
    query.set("from", range.from);
    query.set("to", range.to);
  }
  return query;
}

export function FinanceHeader({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <header className="flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="section-heading text-[28px]">{title}</h1><p className="mt-1 text-sm text-ink-muted">{description}</p></div>
    {children && <div className="flex min-w-0 flex-wrap items-end gap-2">{children}</div>}
  </header>;
}

export function FinanceSummary({ cards }: { cards: { label: string; amount?: number; note?: string; color?: string }[] }) {
  return <dl className={`grid gap-2.5 sm:grid-cols-2 sm:gap-3 ${cards.length === 3 ? "lg:grid-cols-3" : ""}`}>
    {cards.map(({label,amount,note,color}) => <div key={label} className={financePanel}>
      <dt className="text-sm font-semibold text-ink-muted">{label}</dt>
      <dd className={`mt-1 text-[28px] leading-tight font-bold tabular-nums [overflow-wrap:anywhere] ${color ?? "text-forest"}`}>{amount == null ? "—" : formatMoney(amount)}</dd>
      {note && <dd className="mt-1 text-sm text-ink-muted">{note}</dd>}
    </div>)}
  </dl>;
}

const presets: [DatePreset, string][] = [
  ["today", "Today"], ["15d", "Last 15 Days"], ["30d", "Last 30 Days"],
  ["90d", "Last 3 Months"], ["all", "All Time"], ["custom", "Custom Range"],
];

export function FinanceDateFilter({ value, onChange }: { value: DateRangeValue; onChange: (range: DateRangeValue) => void }) {
  const [custom, setCustom] = useState(value.preset === "custom");
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  const [invalid, setInvalid] = useState(false);
  return <form className="flex min-w-0 flex-wrap items-end gap-2" onSubmit={event => {
    event.preventDefault();
    if (!from || !to || from > to) { setInvalid(true); return; }
    setInvalid(false);
    onChange({ preset: "custom", from, to });
  }}>
    <select aria-label="Date range" value={custom ? "custom" : value.preset} className={`${financeField} w-auto`}
      onChange={event => {
        const preset = event.target.value as DatePreset;
        setCustom(preset === "custom");
        setInvalid(false);
        if (preset !== "custom") onChange({ ...value, preset });
      }}>
      {presets.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
    {custom && <div className="grid w-full min-w-0 grid-cols-2 items-end gap-2 sm:flex sm:w-auto">
      <label className="grid min-w-0 gap-1 text-sm">From<input className={financeField} type="date" required value={from} onChange={event=>setFrom(event.target.value)} /></label>
      <label className="grid min-w-0 gap-1 text-sm">To<input className={financeField} type="date" required value={to} onChange={event=>setTo(event.target.value)} /></label>
      <button type="submit" className="col-span-2 min-h-11 rounded-xl bg-bottle px-4 text-sm font-semibold text-white">Apply</button>
    </div>}
    {invalid && <p role="alert" className="w-full text-sm text-destructive">Choose a start date on or before the end date.</p>}
  </form>;
}

export function FinancePeriod({ range }: { range?: { from: string; to: string } }) {
  if (!range) return null;
  return <p className="text-sm text-ink-muted">{range.from === "All Time" ? "All time" : financeDate(range.from)} – {financeDate(range.to)} · Dhaka time</p>;
}

export function useFinanceData<T>(url: string | null, revision = 0) {
  const [result, setResult] = useState<{url: string; revision: number; data?: T; error?: string}>();
  useEffect(() => {
    if (!url) return;
    const request = new AbortController();
    fetch(url, { cache: "no-store", signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error("Could not load this report. Try again.");
        return response.json() as Promise<T>;
      })
      .then(data => { if (!request.signal.aborted) setResult({url,revision,data}); })
      .catch(() => { if (!request.signal.aborted) setResult({url,revision,error:"Could not load this report. Try again."}); });
    return () => request.abort();
  }, [url, revision]);
  const current = result?.url === url && result.revision === revision ? result : undefined;
  return { data: current?.data, error: current?.error, loading: !!url && !current };
}

export function FinanceStatus({ loading, error, onRetry }: { loading: boolean; error?: string; onRetry: () => void }) {
  if (loading) return <p role="status" className="text-sm text-ink-muted">Loading finance records…</p>;
  if (!error) return null;
  return <div role="alert" className={`${financePanel} flex flex-wrap items-center justify-between gap-2 text-sm text-destructive`}>
    {error}<button type="button" className="min-h-11 font-semibold underline" onClick={onRetry}>Retry</button>
  </div>;
}
