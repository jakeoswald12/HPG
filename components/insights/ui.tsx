"use client";
import { useState, type ReactNode } from "react";

/* Small building blocks shared by the white papers. Plain HTML/CSS bars so they scale cleanly on phones. */

export const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const k$ = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 2)}M` : n >= 1000 ? `$${(n / 1000).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, "")}k` : `$${n}`);
export const pct = (n: number, d = 0) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}%`;

export function Section({ id, kicker, title, children }: { id?: string; kicker?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4">
      <div>
        {kicker && <div className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">{kicker}</div>}
        <h2 className="text-[22px] font-bold leading-tight tracking-tight text-stone-900 md:text-2xl">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="space-y-2 text-[16px] leading-snug text-stone-800">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" /><span>{it}</span></li>
      ))}
    </ul>
  );
}

/** Footnote marker. */
export const Fn = ({ n }: { n: number }) => (
  <a href={`#fn${n}`} className="ml-0.5 align-super text-[11px] font-semibold text-brand-700 no-underline">{n}</a>
);

export function Figure({ title, note, children, actions }: { title: string; note?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <figure className="card space-y-3 !p-4 md:!p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <figcaption className="text-[15px] font-semibold text-stone-900">{title}</figcaption>
        {actions}
      </div>
      {children}
      {note && <div className="text-xs leading-relaxed text-stone-500">{note}</div>}
    </figure>
  );
}

export function Toggle<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { key: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-stone-100 p-1">
      {options.map((o) => (
        <button key={o.key} type="button" onClick={() => onChange(o.key)}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${value === o.key ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"}`}>{o.label}</button>
      ))}
    </div>
  );
}

/** Big-number tile. */
export function Stat({ value, label, sub, tone = "ink" }: { value: string; label: string; sub?: string; tone?: "ink" | "up" | "down" }) {
  const c = tone === "up" ? "text-brand-700" : tone === "down" ? "text-brand-600/60" : "text-stone-900";
  return (
    <div className="rounded-2xl border border-stone-200/80 bg-white p-4">
      <div className={`text-[26px] font-bold leading-none tracking-tight tabular-nums ${c}`}>{value}</div>
      <div className="mt-1.5 text-sm font-medium text-stone-700">{label}</div>
      {sub && <div className="text-xs text-stone-500">{sub}</div>}
    </div>
  );
}

/** Vertical columns with value labels; tap a column to highlight it. */
export function Columns({ items, fmt, color = "#9b1d2e", height = 180, hi }: { items: { label: string; value: number; sub?: string }[]; fmt: (v: number) => string; color?: string; height?: number; hi?: number }) {
  const [sel, setSel] = useState<number | null>(hi ?? null);
  const max = Math.max(...items.map((i) => i.value)) || 1;
  return (
    <div>
      <div className="flex items-end gap-1.5 sm:gap-3" style={{ height }}>
        {items.map((it, i) => (
          <button key={i} type="button" onClick={() => setSel(sel === i ? null : i)} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            <span className={`mb-1 text-[11px] font-semibold tabular-nums sm:text-xs ${sel === i ? "text-stone-900" : "text-stone-600"}`}>{fmt(it.value)}</span>
            <span className="w-full rounded-t-md transition-all" style={{ height: `${(it.value / max) * 100}%`, background: color, opacity: sel == null || sel === i ? 1 : 0.35 }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 border-t border-stone-200 pt-1.5 sm:gap-3">
        {items.map((it, i) => <div key={i} className="min-w-0 flex-1 text-center text-[11px] leading-tight text-stone-500 sm:text-xs">{it.label}{it.sub && <div className="text-stone-400">{it.sub}</div>}</div>)}
      </div>
    </div>
  );
}

/** Horizontal bars from a zero line, positive right (green) and negative left (red). */
export function Diverge({ rows, fmt, onPick, picked, gray }: {
  rows: { key: string; label: string; value: number; lo?: number; hi?: number }[]; fmt: (v: number) => string; onPick?: (k: string) => void; picked?: string | null; gray?: (k: string) => boolean;
}) {
  const ext = Math.max(...rows.flatMap((r) => [Math.abs(r.value), Math.abs(r.hi ?? 0), Math.abs(r.lo ?? 0)]), 1);
  const neg = rows.some((r) => r.value < 0);
  const zero = neg ? 40 : 0; // % from left where the zero line sits
  const span = neg ? 46 : 82;
  const W = (v: number) => (Math.abs(v) / ext) * (v < 0 ? zero - 12 : span);
  return (
    <div className="space-y-1.5">
      {rows.map((r) => {
        const g = gray?.(r.key);
        const col = g ? "#ead3d6" : r.value >= 0 ? "#9b1d2e" : "#5e101b";
        return (
          <button key={r.key} type="button" onClick={() => onPick?.(r.key)}
            className={`grid w-full grid-cols-[8.5rem_1fr] items-center gap-2 rounded-lg px-1 py-0.5 text-left sm:grid-cols-[11rem_1fr] ${picked === r.key ? "bg-stone-100" : ""}`}>
            <span className={`text-[12.5px] leading-tight sm:text-[13px] ${g ? "text-stone-400" : "font-medium text-stone-800"}`}>{r.label}</span>
            <span className="relative block h-6">
              {neg && <span className="absolute inset-y-0 w-px bg-stone-300" style={{ left: `${zero}%` }} />}
              <span className="absolute top-1 h-4 rounded" style={{ background: col, width: `${W(r.value)}%`, left: r.value >= 0 ? `${zero}%` : `${zero - W(r.value)}%` }} />
              <span className={`absolute top-0.5 text-[12px] font-semibold tabular-nums ${g ? "text-stone-400" : "text-stone-800"}`}
                style={r.value >= 0 ? { left: `calc(${zero + W(r.value)}% + 4px)` } : { right: `calc(${100 - zero + W(r.value)}% + 4px)` }}>{fmt(r.value)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
