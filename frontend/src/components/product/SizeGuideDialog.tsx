"use client";

import { Ruler } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { SizeGuideDTO } from "@/types/storefront";

export function SizeGuideDialog({
  chartKey,
  sizeGuides,
}: {
  chartKey?: string;
  sizeGuides?: SizeGuideDTO[];
}) {
  const normalizedKey = chartKey?.trim().toLowerCase();
  if (!sizeGuides || sizeGuides.length === 0 || normalizedKey === "none") {
    return null;
  }

  const chart =
    (normalizedKey
      ? sizeGuides.find((g) => g.key.toLowerCase() === normalizedKey)
      : undefined) ?? sizeGuides[0];

  if (!chart || chart.columns.length === 0 || chart.rows.length === 0) {
    return null;
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1 text-xs font-semibold text-charcoal transition-colors hover:border-bottle hover:bg-sage/40"
        >
          <Ruler className="size-3.5 text-bottle" />
          Size guide
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-lg rounded-[20px] bg-surface">
        <DialogHeader>
          <DialogTitle>{chart.title}</DialogTitle>
          {chart.note && <DialogDescription>{chart.note}</DialogDescription>}
        </DialogHeader>

        <div className="mt-2 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-ivory text-xs font-semibold text-ink-muted">
              <tr>
                {chart.columns.map((col, idx) => (
                  <th key={`${col}-${idx}`} className="px-4 py-2.5">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {chart.rows.map((row, rIdx) => (
                <tr key={`${row[0] ?? "row"}-${rIdx}`}>
                  {row.map((cell, idx) => (
                    <td
                      key={idx}
                      className={
                        idx === 0
                          ? "px-4 py-2.5 font-semibold text-charcoal"
                          : "px-4 py-2.5 text-ink-muted"
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
