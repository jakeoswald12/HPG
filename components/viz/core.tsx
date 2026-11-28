"use client";
/**
 * Small, dependency-free SVG chart toolkit for the HPG analytics library.
 * Palette = the validated reference categorical order (never cycled; > 8 series fold to "Other").
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const OTHER = "#9ca3af";
export const SEQ = ["#cce3fd", "#b6d5f8", "#9dc8f7", "#84b9f3", "#6aabf1", "#519ced", "#338ced", "#257de0", "#2370cd", "#1b64be", "#1757ac", "#0f4a96", "#0e3d7e"];
export const DIV_NEG = "#ec4647", DIV_POS = "#257de0", DIV_MID = "#efefef";
export const INK = "#191919", INK2 = "#666666", GRID = "#ececec", AXIS = "#d4d4d4";

/** Sequential color for t in [0,1] (light → dark blue). */
export const seq = (t: number) => SEQ[Math.max(0, Math.min(SEQ.length - 1, Math.round((Number.isFinite(t) ? t : 0) * (SEQ.length - 1))))];
/** Diverging color for t in [-1,1]: red ← gray → blue. */
export function diverge(t: number) {
  const c = Math.max(-1, Math.min(1, t || 0));
  const mix = (a: string, b: string, k: number) => {
    const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [x, y] = [p(a), p(b)];
    return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
  };
  return c >= 0 ? mix(DIV_MID, DIV_POS, c) : mix(DIV_MID, DIV_NEG, -c);
}

/** Stable color assignment: an entity keeps its slot while it stays selected. */
export function useSlots(keys: string[]) {
  const ref = useRef<Map<string, number>>(new Map());
  const m = ref.current;
  for (const k of [...m.keys()]) if (!keys.includes(k)) m.delete(k);
  for (const k of keys) if (!m.has(k)) { const used = new Set(m.values()); const free = SERIES.findIndex((_, i) => !used.has(i)); m.set(k, free === -1 ? -1 : free); }
  return (k: string) => { const i = m.get(k); return i == null || i < 0 ? OTHER : SERIES[i]; };
}

export function useWidth<T extends HTMLElement>(fallback = 720) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export type Scale = ((v: number) => number) & { domain: [number, number]; range: [number, number]; invert: (p: number) => number; ticks: (n?: number) => number[] };
export function linear(domain: [number, number], range: [number, number]): Scale {
  let [d0, d1] = domain; if (d0 === d1) { d0 -= 1; d1 += 1; }
  const [r0, r1] = range;
  const f = ((v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0)) as Scale;
  f.domain = [d0, d1]; f.range = range;
  f.invert = (p) => d0 + ((p - r0) / (r1 - r0)) * (d1 - d0);
  f.ticks = (n = 5) => niceTicks(d0, d1, n);
  return f;
}
export function niceTicks(lo: number, hi: number, n = 5) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  const span = hi - lo || Math.abs(hi) || 1;
  const step0 = span / Math.max(1, n); const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? 10 * mag;
  const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
export function extent(vs: number[], padFrac = 0.05): [number, number] {
  const xs = vs.filter(Number.isFinite); if (!xs.length) return [0, 1];
  let lo = Math.min(...xs), hi = Math.max(...xs); const p = (hi - lo || Math.abs(hi) || 1) * padFrac; lo -= p; hi += p;
  return [lo, hi];
}
export const fmtNum = (v: number | null | undefined, d = 2) => v == null || !Number.isFinite(v) ? "—" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : (+v.toFixed(d)).toString();

/** A floating tooltip positioned in chart coordinates. Values lead, labels follow. */
export function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = x > w * 0.6 ? undefined : x + 14, right = x > w * 0.6 ? w - x + 14 : undefined;
  return (
    <div className="pointer-events-none absolute z-10 max-w-xs rounded-lg border border-stone-200 bg-white/95 px-3 py-2 text-xs shadow-lg" style={{ top: Math.max(0, y - 10), left, right }}>
      {children}
    </div>
  );
}
export const TipRow = ({ color, value, label }: { color?: string; value: ReactNode; label: ReactNode }) => (
  <div className="flex items-center gap-2 whitespace-nowrap">
    {color && <span className="inline-block h-0.5 w-3" style={{ background: color }} />}
    <span className="font-semibold text-stone-900">{value}</span><span className="text-stone-500">{label}</span>
  </div>
);

export function Legend({ items, onToggle, hidden }: { items: { key: string; label: string; color: string; kind?: "line" | "dot" | "rect" }[]; onToggle?: (k: string) => void; hidden?: Set<string> }) {
  if (items.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700">
      {items.map((it) => (
        <button key={it.key} type="button" onClick={() => onToggle?.(it.key)} className={`flex items-center gap-1.5 ${hidden?.has(it.key) ? "opacity-35" : ""} ${onToggle ? "hover:underline" : "cursor-default"}`}>
          {it.kind === "dot" ? <span className="inline-block h-2 w-2 rounded-full" style={{ background: it.color }} />
            : it.kind === "rect" ? <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />
            : <span className="inline-block h-0.5 w-4" style={{ background: it.color }} />}
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** Chart frame with title, subtitle, actions, and a "table" toggle so no value is hover-only. */
export function ChartCard({ title, subtitle, children, table, actions, csv }: {
  title: string; subtitle?: ReactNode; children: ReactNode; table?: ReactNode; actions?: ReactNode; csv?: () => string[][];
}) {
  const [showTable, setShowTable] = useState(false);
  const download = () => {
    if (!csv) return;
    const rows = csv(); const text = rows.map((r) => r.map((c) => /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = `${title.replace(/\W+/g, "-").toLowerCase()}.csv`; a.click();
  };
  return (
    <section className="card space-y-3 break-inside-avoid">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="font-semibold">{title}</h3>{subtitle && <div className="text-sm text-stone-500">{subtitle}</div>}</div>
        <div className="no-print flex flex-wrap items-center gap-1.5">
          {actions}
          {table && <button type="button" className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs hover:bg-stone-50" onClick={() => setShowTable((s) => !s)}>{showTable ? "Chart" : "Table"}</button>}
          {csv && <button type="button" className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs hover:bg-stone-50" onClick={download}>CSV</button>}
        </div>
      </div>
      {showTable && table ? <div className="max-h-[480px] overflow-auto">{table}</div> : children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">{children}</div>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "up" | "down" }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className={`mt-0.5 text-xs ${tone === "up" ? "text-green-700" : tone === "down" ? "text-red-700" : "text-stone-500"}`}>{sub}</div>}
    </div>
  );
}

/** Axis helpers drawn inside an <svg>. */
export function XAxis({ s, y, ticks, fmt = (v) => fmtNum(v), label }: { s: Scale; y: number; ticks?: number[]; fmt?: (v: number) => string; label?: string }) {
  const t = ticks ?? s.ticks(Math.max(2, Math.floor(Math.abs(s.range[1] - s.range[0]) / 80)));
  return (
    <g>
      <line x1={s.range[0]} x2={s.range[1]} y1={y} y2={y} stroke={AXIS} />
      {t.map((v) => { const px = s(v); const lo = Math.min(...s.range), hi = Math.max(...s.range); return <text key={v} x={px} y={y + 16} textAnchor={px - lo < 18 ? "start" : hi - px < 18 ? "end" : "middle"} fontSize="11" fill={INK2}>{fmt(v)}</text>; })}
      {label && <text x={(s.range[0] + s.range[1]) / 2} y={y + 34} textAnchor="middle" fontSize="11" fill={INK2}>{label}</text>}
    </g>
  );
}
export function YGrid({ s, x0, x1, fmt = (v) => fmtNum(v), label, n }: { s: Scale; x0: number; x1: number; fmt?: (v: number) => string; label?: string; n?: number }) {
  const t = s.ticks(n ?? Math.max(2, Math.floor(Math.abs(s.range[0] - s.range[1]) / 50)));
  return (
    <g>
      {t.map((v) => (
        <g key={v}><line x1={x0} x2={x1} y1={s(v)} y2={s(v)} stroke={GRID} />
          <text x={x0 - 6} y={s(v) + 4} textAnchor="end" fontSize="11" fill={INK2}>{fmt(v)}</text></g>
      ))}
      {label && <text transform={`translate(${x0 - 44},${(s.range[0] + s.range[1]) / 2}) rotate(-90)`} textAnchor="middle" fontSize="11" fill={INK2}>{label}</text>}
    </g>
  );
}

/** Two-thumb range control (used for year windows). */
export function RangeSlider({ min, max, value, onChange, step = 1, label }: { min: number; max: number; value: [number, number]; onChange: (v: [number, number]) => void; step?: number; label?: string }) {
  const [a, b] = value;
  return (
    <div className="flex w-full min-w-0 items-center gap-2 text-sm sm:w-auto">
      {label && <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</span>}
      <input type="number" inputMode="numeric" className="w-[4.5rem] shrink-0 rounded-md border px-2 py-1" value={a} min={min} max={b} step={step} onChange={(e) => onChange([Math.min(+e.target.value, b), b])} />
      <div className="relative h-6 min-w-0 flex-1 sm:w-40 sm:flex-none">
        <input type="range" className="range-thumb absolute inset-0 w-full" min={min} max={max} step={step} value={a} onChange={(e) => onChange([Math.min(+e.target.value, b), b])} />
        <input type="range" className="range-thumb absolute inset-0 w-full" min={min} max={max} step={step} value={b} onChange={(e) => onChange([a, Math.max(+e.target.value, a)])} />
      </div>
      <input type="number" inputMode="numeric" className="w-[4.5rem] shrink-0 rounded-md border px-2 py-1" value={b} min={a} max={max} step={step} onChange={(e) => onChange([a, Math.max(+e.target.value, a)])} />
    </div>
  );
}

export function Chips<T extends string>({ options, value, onChange, max }: { options: { key: T; label: string; color?: string }[]; value: T[]; onChange: (v: T[]) => void; max?: number }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => {
        const on = value.includes(o.key);
        return (
          <button key={o.key} type="button"
            onClick={() => onChange(on ? value.filter((v) => v !== o.key) : max && value.length >= max ? [...value.slice(1), o.key] : [...value, o.key])}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${on ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"}`}>
            {on && o.color && <span className="inline-block h-2 w-2 rounded-full" style={{ background: o.color }} />}{o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex overflow-hidden rounded-lg border border-stone-300 text-xs">
      {options.map((o) => (
        <button key={o.key} type="button" onClick={() => onChange(o.key)}
          className={`px-2.5 py-1.5 ${value === o.key ? "bg-stone-900 text-white" : "bg-white text-stone-700 hover:bg-stone-50"}`}>{o.label}</button>
      ))}
    </div>
  );
}
