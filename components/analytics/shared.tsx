"use client";
import type { Filters, HA } from "@/lib/analytics";
import { METRICS, PRESETS } from "@/lib/analytics";
import { TRAITS } from "@/lib/traits";
import { Chips } from "@/components/viz/core";

export type BoardProps = {
  rows: HA[]; herd: HA[]; all: HA[]; byId: Map<string, HA>; refs: Record<string, Record<string, number>>;
  filters: Filters; setFilters: (f: Filters) => void; open: (id: string) => void;
};

export function MetricSelect({ value, onChange, kinds = ["epd", "pct", "acc", "perf", "birth"], className = "" }: {
  value: string; onChange: (v: string) => void; kinds?: string[]; className?: string;
}) {
  const groups = new Map<string, typeof METRICS>();
  METRICS.filter((m) => kinds.includes(m.kind)).forEach((m) => { const g = m.kind === "epd" ? `EPDs — ${m.group}` : m.group; (groups.get(g) ?? groups.set(g, []).get(g)!).push(m); });
  return (
    <select className={`rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {[...groups.entries()].map(([g, ms]) => <optgroup key={g} label={g}>{ms.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>)}
    </select>
  );
}

export function TraitPicker({ value, onChange, color, max = 8 }: { value: string[]; onChange: (v: string[]) => void; color?: (k: string) => string; max?: number }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Quick sets</span>
        {PRESETS.map((p) => <button key={p.key} type="button" className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs hover:bg-stone-50" onClick={() => onChange(p.traits.slice(0, max))}>{p.label}</button>)}
        <button type="button" className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs hover:bg-stone-50" onClick={() => onChange([])}>Clear</button>
      </div>
      <Chips max={max} value={value} onChange={onChange} options={TRAITS.map((t) => ({ key: t.key, label: t.key, color: color?.(t.key) }))} />
      <div className="text-[11px] text-stone-400">Up to {max} at a time; picking another drops the oldest.</div>
    </div>
  );
}

export const T = ({ children }: { children: React.ReactNode }) => <table className="grid-t">{children}</table>;
