"use client";

import { Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type DatePreset = "today" | "15d" | "30d" | "90d" | "all" | "custom";

export interface DateRangeValue {
  preset: DatePreset;
  from: string;
  to: string;
}

const BASE_PRESETS: Array<{ key: DatePreset; label: string }> = [
  { key: "today", label: "Today" },
  { key: "15d", label: "15 Days" },
  { key: "30d", label: "30 Days" },
  { key: "90d", label: "3 Months" },
  { key: "all", label: "All Time" },
  { key: "custom", label: "Custom" },
];

export function DateRangeFilter({
  value,
  onChange,
  loading = false,
  includeAllTime = false,
}: {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  loading?: boolean;
  includeAllTime?: boolean;
}) {
  const presets = includeAllTime
    ? BASE_PRESETS
    : BASE_PRESETS.filter((p) => p.key !== "all");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1">
        {presets.map((p) => {
          const active = value.preset === p.key;
          return (
            <button
              key={p.key}
              type="button"
              disabled={loading}
              onClick={() => onChange({ ...value, preset: p.key })}
              className={cn(
                "h-8 rounded-full px-3.5 text-xs font-semibold transition-colors",
                active
                  ? "bg-bottle text-white"
                  : "text-ink-muted hover:bg-sage/45 hover:text-charcoal"
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {value.preset === "custom" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-1.5">
          <Calendar className="size-3.5 text-bottle" />
          <Input
            type="date"
            aria-label="Start date"
            value={value.from}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className="h-8 w-auto rounded-lg border-0 bg-ivory px-2 text-xs"
          />
          <span className="text-xs text-ink-muted">to</span>
          <Input
            type="date"
            aria-label="End date"
            value={value.to}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className="h-8 w-auto rounded-lg border-0 bg-ivory px-2 text-xs"
          />
        </div>
      )}
    </div>
  );
}
