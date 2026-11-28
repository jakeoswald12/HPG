"use client";
import { useState, type ReactNode } from "react";
import { INK, INK2, Tip, TipRow, XAxis, YGrid, extent, fmtNum, linear, useWidth } from "./core";

/* ---------- Histogram: one or more overlaid cohorts on shared bins ---------- */
export function Histogram({ groups, height = 260, bins = 24, xLabel, xFmt = (v) => fmtNum(v), refs = [], asShare = true }: {
  groups: { key: string; label: string; color: string; values: number[] }[]; height?: number; bins?: number; xLabel?: string;
  xFmt?: (v: number) => string; refs?: { v: number; label: string }[]; asShare?: boolean;
}) {
  const [wrap, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const m = { l: 48, r: 12, t: 10, b: 42 };
  const all = groups.flatMap((g) => g.values);
  const [lo, hi] = extent(all.concat(refs.map((r) => r.v)), 0.02);
  const step = (hi - lo) / bins;
  const counts = groups.map((g) => { const c = Array(bins).fill(0); g.values.forEach((v) => { c[Math.min(bins - 1, Math.max(0, Math.floor((v - lo) / step)))]++; }); return c.map((n) => asShare ? (g.values.length ? n / g.values.length : 0) : n); });
  const x = linear([lo, hi], [m.l, W - m.r]);
  const y = linear([0, Math.max(0.0001, ...counts.flat()) * 1.1], [height - m.b, m.t]);
  const bw = (W - m.l - m.r) / bins;
  const sub = groups.length > 1 ? Math.max(1, (bw - 2) / groups.length) : bw - 2;
  return (
    <div ref={wrap} className="relative w-full">
      <svg width={W} height={height} onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; const i = Math.floor((px - m.l) / bw); setHover(i >= 0 && i < bins ? i : null); }}>
        <YGrid s={y} x0={m.l} x1={W - m.r} fmt={(v) => asShare ? `${Math.round(v * 100)}%` : fmtNum(v, 0)} n={4} />
        <XAxis s={x} y={height - m.b} fmt={xFmt} label={xLabel} />
        {counts.map((c, gi) => c.map((v, i) => v > 0 && (
          <rect key={gi + ":" + i} x={m.l + i * bw + 1 + (groups.length > 1 ? gi * sub : 0)} y={y(v)} width={Math.max(1, sub - (groups.length > 1 ? 1 : 0))} height={Math.max(0, y(0) - y(v))}
            rx={Math.min(2, sub / 3)} fill={groups[gi].color} opacity={hover == null || hover === i ? 0.9 : 0.45} />
        )))}
        {refs.map((r) => <g key={r.label}><line x1={x(r.v)} x2={x(r.v)} y1={m.t} y2={height - m.b} stroke={INK} strokeDasharray="4 3" /><text x={x(r.v) + 3} y={m.t + 10} fontSize="10" fill={INK2}>{r.label}</text></g>)}
      </svg>
      {hover != null && (
        <Tip x={m.l + hover * bw + bw / 2} y={m.t} w={W}>
          <div className="mb-1 font-semibold">{xFmt(lo + hover * step)} to {xFmt(lo + (hover + 1) * step)}</div>
          {groups.map((g, gi) => <TipRow key={g.key} color={g.color} value={asShare ? `${Math.round(counts[gi][hover] * 1000) / 10}%` : counts[gi][hover]} label={`${g.label}${asShare ? ` (${Math.round(counts[gi][hover] * g.values.length)} head)` : ""}`} />)}
        </Tip>
      )}
    </div>
  );
}

/* ---------- Heatmap: rows × cols; color function supplied ---------- */
export function Heatmap({ rows, cols, value, color, fmt = (v) => fmtNum(v), cell = 34, rowLabelW = 120, tip, onCell }: {
  rows: { key: string; label: string }[]; cols: { key: string; label: string }[]; value: (r: string, c: string) => number | null;
  color: (v: number) => string; fmt?: (v: number) => string; cell?: number; rowLabelW?: number; tip?: (r: string, c: string, v: number) => ReactNode; onCell?: (r: string, c: string) => void;
}) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const headH = 64;
  const W = rowLabelW + cols.length * cell + 40, H = headH + rows.length * cell;
  return (
    <div className="relative overflow-x-auto">
      <svg width={W} height={H} onPointerLeave={() => setHover(null)}>
        {cols.map((c, j) => <text key={c.key} transform={`translate(${rowLabelW + j * cell + cell / 2},${headH - 6}) rotate(-50)`} fontSize="11" fill={INK2}>{c.label}</text>)}
        {rows.map((r, i) => (
          <g key={r.key}>
            <text x={rowLabelW - 6} y={headH + i * cell + cell / 2 + 4} textAnchor="end" fontSize="11" fill={INK}>{r.label.length > 18 ? r.label.slice(0, 17) + "…" : r.label}</text>
            {cols.map((c, j) => {
              const v = value(r.key, c.key);
              return (
                <g key={c.key} onPointerEnter={() => setHover([i, j])} onClick={() => onCell?.(r.key, c.key)} className={onCell ? "cursor-pointer" : ""}>
                  <rect x={rowLabelW + j * cell + 1} y={headH + i * cell + 1} width={cell - 2} height={cell - 2} rx={3} fill={v == null ? "#f5f5f5" : color(v)}
                    stroke={hover?.[0] === i && hover?.[1] === j ? INK : "none"} strokeWidth={1.5} />
                  {v != null && cell >= 30 && <text x={rowLabelW + j * cell + cell / 2} y={headH + i * cell + cell / 2 + 4} textAnchor="middle" fontSize="10" fill={INK}>{fmt(v)}</text>}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      {hover && (() => { const r = rows[hover[0]], c = cols[hover[1]]; const v = value(r.key, c.key); if (v == null) return null;
        return <Tip x={rowLabelW + hover[1] * cell + cell} y={headH + hover[0] * cell} w={W}><div className="font-semibold">{r.label} × {c.label}</div>{tip ? tip(r.key, c.key, v) : <TipRow value={fmt(v)} label="" />}</Tip>; })()}
    </div>
  );
}

/* ---------- Horizontal bars (sorted ranking) ---------- */
export function HBars({ items, fmt = (v) => fmtNum(v), color = "#257de0", negColor = "#ec4647", refLine, max = 30, onClick }: {
  items: { key: string; label: string; value: number; sub?: string; color?: string }[]; fmt?: (v: number) => string; color?: string; negColor?: string;
  refLine?: { v: number; label: string }; max?: number; onClick?: (k: string) => void;
}) {
  const [wrap, W] = useWidth<HTMLDivElement>();
  const shown = items.slice(0, max);
  const labelW = Math.min(220, Math.max(110, W * 0.3)), valueW = 64, rowH = 24;
  const vals = shown.map((i) => i.value).concat(refLine ? [refLine.v] : [], [0]);
  const x = linear([Math.min(...vals), Math.max(...vals)], [labelW, W - valueW]);
  return (
    <div ref={wrap} className="w-full">
      <svg width={W} height={shown.length * rowH + 8}>
        {refLine && <g><line x1={x(refLine.v)} x2={x(refLine.v)} y1={0} y2={shown.length * rowH} stroke={INK2} strokeDasharray="4 3" /></g>}
        <line x1={x(0)} x2={x(0)} y1={0} y2={shown.length * rowH} stroke="#d4d4d4" />
        {shown.map((it, i) => {
          const a = x(Math.min(0, it.value)), b = x(Math.max(0, it.value));
          return (
            <g key={it.key} className={onClick ? "cursor-pointer" : ""} onClick={() => onClick?.(it.key)}>
              <rect x={0} y={i * rowH} width={W} height={rowH} fill="transparent" />
              <text x={labelW - 8} y={i * rowH + 16} textAnchor="end" fontSize="12" fill={INK}>{it.label.length > 28 ? it.label.slice(0, 27) + "…" : it.label}{it.sub ? <tspan fill={INK2} fontSize="10"> {it.sub}</tspan> : null}</text>
              <rect x={a} y={i * rowH + 5} width={Math.max(1, b - a)} height={rowH - 10} rx={3} fill={it.color ?? (it.value < 0 ? negColor : color)} />
              <text x={W - valueW + 6} y={i * rowH + 16} fontSize="12" fill={INK} className="tabular-nums">{fmt(it.value)}</text>
            </g>
          );
        })}
      </svg>
      {refLine && <div className="text-[11px] text-neutral-400">Dashed line: {refLine.label}</div>}
      {items.length > max && <div className="text-[11px] text-neutral-400">Showing top {max} of {items.length}</div>}
    </div>
  );
}

/* ---------- Strip / distribution per category (jittered dots + median and IQR) ---------- */
export function Strip({ cats, height = 320, yFmt = (v) => fmtNum(v), yLabel, refY, onOpen, colorOf, invert }: {
  cats: { key: string; label: string; pts: { id: string; v: number; label: string; color?: string }[] }[]; height?: number; yFmt?: (v: number) => string;
  yLabel?: string; refY?: { v: number; label: string }; onOpen?: (id: string) => void; colorOf?: (catKey: string) => string; invert?: boolean;
}) {
  const [wrap, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ x: number; y: number; label: string; v: number; cat: string } | null>(null);
  const m = { l: 56, r: 12, t: 12, b: 40 };
  const vals = cats.flatMap((c) => c.pts.map((p) => p.v)).concat(refY ? [refY.v] : []);
  const dom = extent(vals);
  const y = linear(invert ? [dom[1], dom[0]] : dom, [height - m.b, m.t]);
  const cw = (W - m.l - m.r) / Math.max(1, cats.length);
  const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * p; const f = Math.floor(i); return s[f] + (s[Math.min(s.length - 1, f + 1)] - s[f]) * (i - f); };
  const jit = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return ((h % 1000) / 1000 - 0.5); };
  return (
    <div ref={wrap} className="relative w-full">
      <svg width={W} height={height} onPointerLeave={() => setHover(null)}>
        <YGrid s={y} x0={m.l} x1={W - m.r} fmt={yFmt} label={yLabel} />
        {refY && <g><line x1={m.l} x2={W - m.r} y1={y(refY.v)} y2={y(refY.v)} stroke={INK2} strokeDasharray="4 4" /><text x={W - m.r - 4} y={y(refY.v) - 4} textAnchor="end" fontSize="10" fill={INK2}>{refY.label}</text></g>}
        {cats.map((c, i) => {
          const cx = m.l + i * cw + cw / 2; const vs = c.pts.map((p) => p.v);
          const q1 = q(vs, 0.25), md = q(vs, 0.5), q3 = q(vs, 0.75);
          const col = colorOf?.(c.key) ?? "#257de0";
          return (
            <g key={c.key}>
              {c.pts.map((p) => (
                <circle key={p.id} cx={cx + jit(p.id) * cw * 0.6} cy={y(p.v)} r={cats.length > 20 ? 2 : 3} fill={p.color ?? col} fillOpacity={0.45} className={onOpen ? "cursor-pointer" : ""}
                  onPointerEnter={(e) => { const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect(); setHover({ x: e.clientX - r.left, y: e.clientY - r.top, label: p.label, v: p.v, cat: c.label }); }}
                  onClick={() => onOpen?.(p.id)} />
              ))}
              {vs.length >= 3 && <>
                <rect x={cx - cw * 0.18} y={Math.min(y(q1), y(q3))} width={cw * 0.36} height={Math.abs(y(q3) - y(q1))} fill="none" stroke={INK} strokeWidth={1.25} rx={2} />
                <line x1={cx - cw * 0.24} x2={cx + cw * 0.24} y1={y(md)} y2={y(md)} stroke={INK} strokeWidth={2.5} />
              </>}
              <text x={cx} y={height - m.b + 16} textAnchor="middle" fontSize={cw < 34 ? 9 : 11} fill={INK2}>{cw < 22 && i % 2 ? "" : c.label}</text>
              <text x={cx} y={height - m.b + 30} textAnchor="middle" fontSize="9" fill="#a3a3a3">{cats.length > 16 ? "" : `n=${vs.length}`}</text>
            </g>
          );
        })}
      </svg>
      {hover && <Tip x={hover.x} y={hover.y} w={W}><div className="font-semibold">{hover.label}</div><TipRow value={yFmt(hover.v)} label={`${yLabel ?? ""} · ${hover.cat}`} /></Tip>}
      <div className="text-[11px] text-neutral-400">Box = middle 50% of the group · thick line = median · each dot is one animal{onOpen ? " (click to open)" : ""}</div>
    </div>
  );
}
