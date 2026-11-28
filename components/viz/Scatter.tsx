"use client";
import { useId, useMemo, useState, type ReactNode } from "react";
import { INK2, Tip, TipRow, XAxis, YGrid, extent, fmtNum, linear, useWidth } from "./core";

export type Pt = { id: string; x: number; y: number; color: string; label: string; sub?: string; flag?: boolean; size?: number };
type Box = { x0: number; x1: number; y0: number; y1: number };

/**
 * Scatter with: nearest-point hover (no pixel hunting), drag a box to select (then zoom to it or list it),
 * optional least-squares fit, reference crosshairs (e.g. breed averages), flagged outliers ringed, click to open.
 */
export function Scatter({ points, height = 420, xLabel, yLabel, xFmt = (v) => fmtNum(v), yFmt = (v) => fmtNum(v), fit, refX, refY, onOpen, onSelect, extraTip, density }: {
  points: Pt[]; height?: number; xLabel?: string; yLabel?: string; xFmt?: (v: number) => string; yFmt?: (v: number) => string;
  fit?: { slope: number; intercept: number } | null; refX?: { v: number; label: string } | null; refY?: { v: number; label: string } | null;
  onOpen?: (id: string) => void; onSelect?: (ids: string[]) => void; extraTip?: (p: Pt) => ReactNode; density?: boolean;
}) {
  const clip = "c" + useId().replace(/:/g, "");
  const [wrap, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<Pt | null>(null);
  const [drag, setDrag] = useState<[number, number, number, number] | null>(null);
  const [zoom, setZoom] = useState<Box | null>(null);
  const [sel, setSel] = useState<Box | null>(null);
  const m = { l: 60, r: 16, t: 12, b: 44 };
  const xd = useMemo<[number, number]>(() => zoom ? [zoom.x0, zoom.x1] : extent(points.map((p) => p.x).concat(refX ? [refX.v] : [])), [zoom, points, refX]);
  const yd = useMemo<[number, number]>(() => zoom ? [zoom.y0, zoom.y1] : extent(points.map((p) => p.y).concat(refY ? [refY.v] : [])), [zoom, points, refY]);
  const x = linear(xd, [m.l, W - m.r]), y = linear(yd, [height - m.b, m.t]);
  const vis = useMemo(() => points.filter((p) => p.x >= xd[0] && p.x <= xd[1] && p.y >= yd[0] && p.y <= yd[1]), [points, xd, yd]);
  // density grid (hotspots) — 2D histogram in screen space
  const cells = useMemo(() => {
    if (!density) return [];
    const nx = 28, ny = 18; const grid = new Map<string, number>();
    vis.forEach((p) => { const i = Math.min(nx - 1, Math.floor(((p.x - xd[0]) / (xd[1] - xd[0])) * nx)); const j = Math.min(ny - 1, Math.floor(((p.y - yd[0]) / (yd[1] - yd[0])) * ny)); grid.set(i + ":" + j, (grid.get(i + ":" + j) ?? 0) + 1); });
    const max = Math.max(1, ...grid.values());
    return [...grid.entries()].map(([k, n]) => { const [i, j] = k.split(":").map(Number); return { i, j, n, t: n / max, nx, ny }; });
  }, [density, vis, xd, yd]);
  const local = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const nearest = (px: number, py: number) => {
    let best: Pt | null = null, bd = 30 * 30;
    for (const p of vis) { const d = (x(p.x) - px) ** 2 + (y(p.y) - py) ** 2; if (d < bd) { bd = d; best = p; } }
    return best;
  };
  const inSel = (p: Pt) => sel && p.x >= sel.x0 && p.x <= sel.x1 && p.y >= sel.y0 && p.y <= sel.y1;
  const selected = sel ? vis.filter(inSel) : [];
  return (
    <div ref={wrap} className="relative w-full select-none">
      <svg width={W} height={height} className="touch-none"
        onPointerMove={(e) => { const [px, py] = local(e); if (drag) setDrag([drag[0], drag[1], px, py]); else setHover(nearest(px, py)); }}
        onPointerLeave={() => { setHover(null); setDrag(null); }}
        onPointerDown={(e) => { const [px, py] = local(e); setDrag([px, py, px, py]); }}
        onPointerUp={(e) => {
          const [px, py] = local(e);
          if (drag && Math.hypot(px - drag[0], py - drag[1]) > 10) {
            const b = { x0: x.invert(Math.min(drag[0], px)), x1: x.invert(Math.max(drag[0], px)), y0: y.invert(Math.max(drag[1], py)), y1: y.invert(Math.min(drag[1], py)) };
            setSel(b); onSelect?.(vis.filter((p) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1).map((p) => p.id));
          } else { const p = nearest(px, py); if (p && onOpen) onOpen(p.id); }
          setDrag(null);
        }}
        onDoubleClick={() => { setZoom(null); setSel(null); onSelect?.([]); }}>
        <YGrid s={y} x0={m.l} x1={W - m.r} fmt={yFmt} label={yLabel} />
        <XAxis s={x} y={height - m.b} fmt={xFmt} label={xLabel} />
        {cells.map((c) => (
          <rect key={c.i + ":" + c.j} x={x(xd[0] + (c.i / c.nx) * (xd[1] - xd[0]))} y={y(yd[0] + ((c.j + 1) / c.ny) * (yd[1] - yd[0]))}
            width={(W - m.l - m.r) / c.nx} height={(height - m.t - m.b) / c.ny} fill="#ec4647" opacity={0.08 + 0.5 * c.t} />
        ))}
        {refX && <g><line x1={x(refX.v)} x2={x(refX.v)} y1={m.t} y2={height - m.b} stroke={INK2} strokeDasharray="4 4" /><text x={x(refX.v) + 4} y={m.t + 10} fontSize="10" fill={INK2}>{refX.label}</text></g>}
        {refY && <g><line x1={m.l} x2={W - m.r} y1={y(refY.v)} y2={y(refY.v)} stroke={INK2} strokeDasharray="4 4" /><text x={W - m.r - 4} y={y(refY.v) - 4} textAnchor="end" fontSize="10" fill={INK2}>{refY.label}</text></g>}
        <g clipPath={`url(#${clip})`}>
          {vis.map((p) => (
            <circle key={p.id} cx={x(p.x)} cy={y(p.y)} r={p.size ?? 4} fill={p.color} fillOpacity={sel && !inSel(p) ? 0.15 : density ? 0.45 : 0.75}
              stroke={p.flag ? "#191919" : "#fff"} strokeWidth={p.flag ? 1.5 : 0.75} />
          ))}
          {fit && <line x1={x(xd[0])} x2={x(xd[1])} y1={y(fit.intercept + fit.slope * xd[0])} y2={y(fit.intercept + fit.slope * xd[1])} stroke="#191919" strokeWidth={1.5} strokeDasharray="6 4" />}
        </g>
        <defs><clipPath id={clip}><rect x={m.l} y={m.t} width={W - m.l - m.r} height={height - m.t - m.b} /></clipPath></defs>
        {hover && <circle cx={x(hover.x)} cy={y(hover.y)} r={(hover.size ?? 4) + 3} fill="none" stroke="#191919" strokeWidth={2} />}
        {drag && <rect x={Math.min(drag[0], drag[2])} y={Math.min(drag[1], drag[3])} width={Math.abs(drag[2] - drag[0])} height={Math.abs(drag[3] - drag[1])} fill="#257de0" opacity={0.1} stroke="#257de0" />}
        {sel && !drag && <rect x={x(sel.x0)} y={y(sel.y1)} width={x(sel.x1) - x(sel.x0)} height={y(sel.y0) - y(sel.y1)} fill="none" stroke="#257de0" strokeDasharray="4 3" />}
      </svg>
      {hover && !drag && (
        <Tip x={x(hover.x)} y={y(hover.y)} w={W}>
          <div className="mb-1 font-semibold">{hover.label}</div>
          {hover.sub && <div className="mb-1 text-neutral-500">{hover.sub}</div>}
          <TipRow value={xFmt(hover.x)} label={xLabel ?? "x"} /><TipRow value={yFmt(hover.y)} label={yLabel ?? "y"} />
          {extraTip?.(hover)}
          {hover.flag && <div className="mt-1 font-semibold text-neutral-900">● Outlier</div>}
        </Tip>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-neutral-400">
        <span>Drag a box to select · click a dot to open the animal · double-click to reset</span>
        {sel && <>
          <span className="font-semibold text-neutral-700">{selected.length} selected</span>
          <button type="button" className="underline" onClick={() => { setZoom(sel); setSel(null); }}>Zoom to box</button>
          <button type="button" className="underline" onClick={() => { setSel(null); onSelect?.([]); }}>Clear</button>
        </>}
        {zoom && <button type="button" className="underline" onClick={() => setZoom(null)}>Zoom out</button>}
      </div>
    </div>
  );
}
