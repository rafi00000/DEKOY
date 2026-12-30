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
import { SIZE_GUIDE_CHARTS } from "@/config/site";

export function SizeGuideDialog({ chartKey = "tops" }: { chartKey?: string }) {
  const chart =
    SIZE_GUIDE_CHARTS[chartKey as keyof typeof SIZE_GUIDE_CHARTS] ??
    SIZE_GUIDE_CHARTS.tops;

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
          <DialogDescription>
            Garment measurements in inches. If you are between sizes, we recommend sizing up for a relaxed drape.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-ivory text-xs font-semibold text-ink-muted">
              <tr>
                {chart.columns.map((col) => (
                  <th key={col} className="px-4 py-2.5">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {chart.rows.map((row) => (
                <tr key={row[0]}>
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
