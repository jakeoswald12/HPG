"use client";
import { useMemo, useState, type ReactNode } from "react";
import { INK2, Tip, TipRow, XAxis, YGrid, extent, fmtNum, linear, useWidth } from "./core";

export type LinePoint = { x: number; y: number | null; lo?: number | null; hi?: number | null; n?: number };
export type LineSeries = { key: string; label: string; color: string; points: LinePoint[]; dashed?: boolean; fmt?: (v: number) => string };
export type RefLine = { y: number; label: string; color?: string };

/**
 * Multi-series line chart: crosshair snaps to the nearest x; drag across the plot to zoom the x window,
 * double-click to reset. Optional bands (lo/hi) per series. One y-axis only.
 */
export function LineChart({ series, height = 300, xFmt = (v) => String(v), yFmt = (v) => fmtNum(v), yLabel, refs = [], xDomain, onXDomain, footer, yZero }: {
  series: LineSeries[]; height?: number; xFmt?: (v: number) => string; yFmt?: (v: number) => string; yLabel?: string;
  refs?: RefLine[]; xDomain?: [number, number] | null; onXDomain?: (d: [number, number] | null) => void; footer?: ReactNode; yZero?: boolean;
}) {
  const [wrap, W] = useWidth<HTMLDivElement>();
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const [localDom, setLocalDom] = useState<[number, number] | null>(null);
  const dom = xDomain !== undefined ? xDomain : localDom;
  const setDom = onXDomain ?? setLocalDom;
  const m = { l: 56, r: 16, t: 12, b: 30 };
  const allX = useMemo(() => [...new Set(series.flatMap((s) => s.points.filter((p) => p.y != null).map((p) => p.x)))].sort((a, b) => a - b), [series]);
  const xs = dom ? allX.filter((x) => x >= dom[0] && x <= dom[1]) : allX;
  const x = linear(xs.length ? [xs[0], xs[xs.length - 1]] : [0, 1], [m.l, W - m.r]);
  const ys = series.flatMap((s) => s.points.filter((p) => xs.includes(p.x)).flatMap((p) => [p.y, p.lo, p.hi])).filter((v): v is number => v != null && Number.isFinite(v));
  refs.forEach((r) => ys.push(r.y)); if (yZero) ys.push(0);
  const y = linear(extent(ys, 0.08), [height - m.b, m.t]);
  const path = (pts: LinePoint[], key: "y" | "lo" | "hi") => {
    let d = ""; let pen = false;
    for (const p of pts) { const v = p[key]; if (v == null || !xs.includes(p.x)) { pen = false; continue; } d += `${pen ? "L" : "M"}${x(p.x).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }
    return d;
  };
  const band = (pts: LinePoint[]) => {
    const ok = pts.filter((p) => p.lo != null && p.hi != null && xs.includes(p.x));
    if (ok.length < 2) return "";
    return "M" + ok.map((p) => `${x(p.x)},${y(p.hi!)}`).join("L") + "L" + [...ok].reverse().map((p) => `${x(p.x)},${y(p.lo!)}`).join("L") + "Z";
  };
  const nearest = (px: number) => xs.length ? xs.reduce((a, b) => Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a) : null;
  const svgX = (e: React.PointerEvent<SVGSVGElement>) => e.clientX - e.currentTarget.getBoundingClientRect().left;
  const hx = hoverX;
  const maxLbl = Math.max(4, ...xs.map((v) => xFmt(v).length)) * 6.5 + 12;
  const every = Math.max(1, Math.ceil((xs.length * maxLbl) / Math.max(1, W - m.l - m.r)));
  const xTicks = xs.length <= 40 ? (() => {
    // keep the last year, then walk left keeping only labels with room between them
    const picked: number[] = [];
    for (const v of xs.filter((_, i) => (xs.length - 1 - i) % every === 0).reverse()) {
      if (!picked.length || x(picked[picked.length - 1]) - x(v) >= maxLbl * (picked.length === 1 ? 1.5 : 1)) picked.push(v); // the last label is right-aligned
    }
    return picked.reverse();
  })() : undefined;
  return (
    <div ref={wrap} className="relative w-full select-none">
      <svg width={W} height={height} className="touch-none"
        onPointerMove={(e) => { const px = svgX(e); setHoverX(nearest(px)); if (drag) setDrag([drag[0], px]); }}
        onPointerLeave={() => { setHoverX(null); setDrag(null); }}
        onPointerDown={(e) => { const px = svgX(e); setDrag([px, px]); }}
        onPointerUp={() => {
          if (drag && Math.abs(drag[1] - drag[0]) > 12) { const a = x.invert(Math.min(...drag)), b = x.invert(Math.max(...drag)); const sel = xs.filter((v) => v >= a && v <= b); if (sel.length >= 2) setDom([sel[0], sel[sel.length - 1]]); }
          setDrag(null);
        }}
        onDoubleClick={() => setDom(null)}>
        <YGrid s={y} x0={m.l} x1={W - m.r} fmt={yFmt} label={yLabel} />
        {yZero && <line x1={m.l} x2={W - m.r} y1={y(0)} y2={y(0)} stroke="#a3a3a3" />}
        <XAxis s={x} y={height - m.b} ticks={xTicks} fmt={xFmt} />
        {refs.map((r) => (
          <g key={r.label}><line x1={m.l} x2={W - m.r} y1={y(r.y)} y2={y(r.y)} stroke={r.color ?? INK2} strokeDasharray="4 4" strokeWidth={1.25} />
            <text x={W - m.r - 4} y={y(r.y) - 4} textAnchor="end" fontSize="10" fill={r.color ?? INK2}>{r.label}</text></g>
        ))}
        {series.map((s) => <path key={s.key + "b"} d={band(s.points)} fill={s.color} opacity={0.12} />)}
        {series.map((s) => <path key={s.key} d={path(s.points, "y")} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" />)}
        {series.map((s) => s.points.filter((p) => p.y != null && xs.includes(p.x) && xs.length <= 40).map((p) => (
          <circle key={s.key + p.x} cx={x(p.x)} cy={y(p.y!)} r={hx === p.x ? 4.5 : 2.5} fill={s.color} stroke="#fff" strokeWidth={hx === p.x ? 2 : 1} />
        )))}
        {/* direct labels at the right end for ≤ 4 series */}
        {series.length >= 2 && series.length <= 4 && (() => {
          const ls = series.map((s) => { const last = [...s.points].reverse().find((p) => p.y != null && xs.includes(p.x)); return last ? { k: s.key, label: s.label, x: x(last.x), y: y(last.y!) - 6 } : null; }).filter((l): l is { k: string; label: string; x: number; y: number } => !!l).sort((a, b) => a.y - b.y);
          for (let i = 1; i < ls.length; i++) if (ls[i].y - ls[i - 1].y < 12) ls[i].y = ls[i - 1].y + 12;
          return ls.map((l) => <text key={l.k + "l"} x={l.x > W - 80 ? W - m.r - 2 : l.x + 6} y={Math.max(m.t + 8, l.y)} fontSize="11" fill={INK2} textAnchor={l.x > W - 80 ? "end" : "start"} paintOrder="stroke" stroke="#fff" strokeWidth={3}>{l.label}</text>);
        })()}
        {hx != null && <line x1={x(hx)} x2={x(hx)} y1={m.t} y2={height - m.b} stroke="#a3a3a3" />}
        {drag && Math.abs(drag[1] - drag[0]) > 2 && <rect x={Math.min(...drag)} y={m.t} width={Math.abs(drag[1] - drag[0])} height={height - m.t - m.b} fill="#257de0" opacity={0.08} />}
      </svg>
      {hx != null && !drag && (
        <Tip x={x(hx)} y={m.t} w={W}>
          <div className="mb-1 font-semibold">{xFmt(hx)}</div>
          {series.map((s) => { const p = s.points.find((q) => q.x === hx); if (!p || p.y == null) return null; const f = s.fmt ?? yFmt;
            return <TipRow key={s.key} color={s.color} value={f(p.y)} label={<>{s.label}{p.n != null ? ` · n=${p.n}` : ""}{p.lo != null && p.hi != null ? ` · ${f(p.lo)} to ${f(p.hi)}` : ""}</>} />; })}
        </Tip>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
        <span>{dom ? <>Zoomed to {xFmt(dom[0])}–{xFmt(dom[1])} · <button type="button" className="underline" onClick={() => setDom(null)}>reset</button></> : "Drag across the chart to zoom · double-click to reset"}</span>
        {footer}
      </div>
    </div>
  );
}
