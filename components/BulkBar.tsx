"use client";
import type { ReactNode } from "react";
import { X } from "lucide-react";

/* The bar that shows up over the People and Herd tables once some rows are ticked. */
export default function BulkBar({ count, noun, plural, onClear, children, panel }: { count: number; noun: string; plural?: string; onClear: () => void; children: ReactNode; panel?: ReactNode }) {
  if (!count) return null;
  return (
    <div className="shrink-0 space-y-3 rounded-2xl border border-stone-300 bg-stone-900 p-3 text-white shadow-lg">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-semibold tabular-nums">{count.toLocaleString()} {count === 1 ? noun : plural ?? `${noun}s`} selected</span>
        {children}
        <button className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-stone-300 hover:text-white" onClick={onClear}><X className="h-4 w-4" />Clear</button>
      </div>
      {panel && <div className="rounded-xl bg-white p-3 text-stone-900">{panel}</div>}
    </div>
  );
}

export const bulkBtn = (on = false) => `inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${on ? "bg-white text-stone-900" : "bg-white/10 text-white hover:bg-white/20"}`;

/** Header checkbox: ticks every row that matches the filters (not just this page). */
export function AllBox({ total, picked, onAll }: { total: number; picked: number; onAll: (on: boolean) => void }) {
  return <input type="checkbox" aria-label="Select all" className="h-4 w-4 align-middle" checked={total > 0 && picked >= total}
    ref={(el) => { if (el) el.indeterminate = picked > 0 && picked < total; }} onChange={(e) => onAll(e.target.checked)} />;
}
