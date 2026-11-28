"use client";
import { useMemo, useState } from "react";
import { better, fmtM, label, linfit, mahal2, mean, METRIC, pearson, quantile, sdev, val, type HA } from "@/lib/analytics";
import { TRAIT, TRAITS } from "@/lib/traits";
import { ChartCard, Empty, Legend, OTHER, RangeSlider, Seg, SERIES, Stat, diverge, seq } from "@/components/viz/core";
import { Scatter, type Pt } from "@/components/viz/Scatter";
import { Heatmap, Histogram } from "@/components/viz/More";
import { MetricSelect, T, type BoardProps } from "./shared";

/* ============ 5. Trait explorer ============ */
const PAIRS: { label: string; x: string; y: string; note: string }[] = [
  { label: "Curve benders: BW vs YW", x: "epd:BW", y: "epd:YW", note: "Upper-left = light birth, big growth. The bulls everyone wants." },
  { label: "WW vs YW", x: "epd:WW", y: "epd:YW", note: "Growth that keeps going after weaning sits above the line." },
  { label: "Marbling vs ribeye", x: "epd:Marb", y: "epd:RE", note: "Upper-right = quality and yield together." },
  { label: "CED vs WW", x: "epd:CED", y: "epd:WW", note: "Calving ease without giving up pounds." },
  { label: "$M vs $B", x: "epd:$M", y: "epd:$B", note: "Maternal value vs end-product value." },
  { label: "Milk vs MW", x: "epd:Milk", y: "epd:MW", note: "Milk without a bigger cow to feed." },
  { label: "Actual adj WW vs WW EPD", x: "epd:WW", y: "perf:WN Adj WT", note: "Do the calves weigh what their genetics predict?" },
  { label: "Scan IMF vs Marb EPD", x: "epd:Marb", y: "perf:USND Adj PCT IMF", note: "Ultrasound marbling against the EPD." },
];
type ColorBy = "sex" | "year" | "sire" | "genomic" | "owner" | "none";

export function ExplorerBoard({ rows, byId, refs, open }: BoardProps) {
  const fromHash = () => { if (typeof window === "undefined") return null; const m = decodeURIComponent(window.location.hash.slice(1)).split("|"); return m.length === 2 && METRIC[`epd:${m[0]}`] && METRIC[`epd:${m[1]}`] ? [`epd:${m[0]}`, `epd:${m[1]}`] : null; };
  const [x, setX] = useState(() => fromHash()?.[0] ?? "epd:BW"); const [y, setY] = useState(() => fromHash()?.[1] ?? "epd:YW");
  const [colorBy, setColorBy] = useState<ColorBy>("year");
  const [showFit, setShowFit] = useState(true); const [density, setDensity] = useState(false);
  const [outCut, setOutCut] = useState(9.21); // chi-square 2 df: 9.21 ≈ 1%, 5.99 ≈ 5%
  const [selected, setSelected] = useState<string[]>([]);
  const data = useMemo(() => rows.map((a) => ({ a, vx: val(a, x), vy: val(a, y) })).filter((d): d is { a: HA; vx: number; vy: number } => d.vx != null && d.vy != null), [rows, x, y]);
  const d2 = useMemo(() => data.length > 5 ? mahal2(data.map((d) => d.vx), data.map((d) => d.vy)) : data.map(() => 0), [data]);
  const topSires = useMemo(() => { const c = new Map<string, number>(); data.forEach((d) => d.a.sire_id && c.set(d.a.sire_id, (c.get(d.a.sire_id) ?? 0) + 1)); return [...c.entries()].sort((p, q) => q[1] - p[1]).slice(0, 3).map(([k]) => k); }, [data]);
  const yrs = data.map((d) => d.a.year ?? 0).filter(Boolean); const y0 = Math.min(...yrs), y1 = Math.max(...yrs);
  const colorOf = (a: HA) => colorBy === "sex" ? (a.sex === "bull" ? SERIES[0] : SERIES[1]) : colorBy === "year" ? seq(0.25 + 0.75 * ((a.year! - y0) / Math.max(1, y1 - y0)))
    : colorBy === "sire" ? (a.sire_id && topSires.includes(a.sire_id) ? SERIES[topSires.indexOf(a.sire_id)] : OTHER) : colorBy === "genomic" ? (a.genomic ? SERIES[2] : OTHER)
    : colorBy === "owner" ? (a.owner === "HPG" ? SERIES[0] : SERIES[1]) : SERIES[0];
  const pts: Pt[] = data.map((d, i) => ({ id: d.a.id, x: d.vx, y: d.vy, color: colorOf(d.a), label: label(d.a), sub: `${d.a.sex === "bull" ? "Bull" : d.a.sex === "female" ? "Female" : ""} · born ${d.a.birth_date ?? "?"} · sire ${d.a.sire_label ?? "?"}`, flag: d2[i] > outCut }));
  const r = pearson(data.map((d) => d.vx), data.map((d) => d.vy));
  const fit = showFit ? linfit(data.map((d) => d.vx), data.map((d) => d.vy)) : null;
  const mx = METRIC[x], my = METRIC[y];
  const refX = mx?.kind === "epd" && refs.non_parent_bulls?.[mx.trait!] != null ? { v: refs.non_parent_bulls[mx.trait!], label: "breed avg" } : mx?.kind === "pct" ? { v: 50, label: "breed avg" } : null;
  const refY = my?.kind === "epd" && refs.non_parent_bulls?.[my.trait!] != null ? { v: refs.non_parent_bulls[my.trait!], label: "breed avg" } : my?.kind === "pct" ? { v: 50, label: "breed avg" } : null;
  const outliers = data.map((d, i) => ({ ...d, d2: d2[i] })).filter((d) => d.d2 > outCut).sort((p, q) => q.d2 - p.d2);
  const sel = selected.map((id) => byId.get(id)).filter(Boolean) as HA[];
  const legend = colorBy === "sex" ? [{ key: "b", label: "Bulls", color: SERIES[0], kind: "dot" as const }, { key: "f", label: "Females", color: SERIES[1], kind: "dot" as const }]
    : colorBy === "sire" ? [...topSires.map((s, i) => ({ key: s, label: byId.get(s)?.name ?? "sire", color: SERIES[i], kind: "dot" as const })), { key: "o", label: "Other sires", color: OTHER, kind: "dot" as const }]
    : colorBy === "genomic" ? [{ key: "g", label: "Genomic-tested", color: SERIES[2], kind: "dot" as const }, { key: "n", label: "Not tested", color: OTHER, kind: "dot" as const }]
    : colorBy === "owner" ? [{ key: "h", label: "Still at HPG", color: SERIES[0], kind: "dot" as const }, { key: "s", label: "Sold / transferred", color: SERIES[1], kind: "dot" as const }] : [];
  const pair = PAIRS.find((p) => p.x === x && p.y === y);
  return (
    <div className="space-y-4">
      <ChartCard title={`${my?.short} vs ${mx?.short}`} subtitle={pair?.note ?? `${mx?.label} (${better(x)}) against ${my?.label} (${better(y)}).`}
        csv={() => [["name", "reg_no", "born", "sex", "sire", mx?.short ?? x, my?.short ?? y, "outlier_score"], ...data.map((d, i) => [label(d.a), d.a.reg_no ?? "", d.a.birth_date ?? "", d.a.sex ?? "", d.a.sire_label ?? "", String(d.vx), String(d.vy), d2[i].toFixed(2)])]}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase text-stone-500">X</span><MetricSelect value={x} onChange={setX} className="max-w-64" />
          <span className="text-xs font-semibold uppercase text-stone-500">Y</span><MetricSelect value={y} onChange={setY} className="max-w-64" />
          <button type="button" className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs" onClick={() => { setX(y); setY(x); }}>Swap</button>
          <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={colorBy} onChange={(e) => setColorBy(e.target.value as ColorBy)}>
            <option value="year">Color: birth year</option><option value="sex">Color: bulls / females</option><option value="sire">Color: top 3 sires</option><option value="genomic">Color: genomic-tested</option><option value="owner">Color: still owned / sold</option><option value="none">Color: none</option>
          </select>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={showFit} onChange={(e) => setShowFit(e.target.checked)} />Trend line</label>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={density} onChange={(e) => setDensity(e.target.checked)} />Hotspots</label>
          <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={outCut} onChange={(e) => setOutCut(+e.target.value)}>
            <option value={13.82}>Outliers: extreme (0.1%)</option><option value={9.21}>Outliers: 1%</option><option value={5.99}>Outliers: 5%</option><option value={1e9}>Outliers: off</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1">{PAIRS.map((p) => <button key={p.label} type="button" onClick={() => { setX(p.x); setY(p.y); }} className={`rounded-full border px-2.5 py-1 text-xs ${p.x === x && p.y === y ? "border-stone-900 bg-stone-900 text-white" : "hover:bg-stone-50"}`}>{p.label}</button>)}</div>
        {colorBy === "year" ? <div className="flex items-center gap-2 text-xs text-stone-600">Born {y0}<span className="h-2 w-32 rounded" style={{ background: `linear-gradient(90deg, ${seq(0.25)}, ${seq(1)})` }} />{y1}</div> : <Legend items={legend} />}
        {pts.length < 3 ? <Empty>Not enough animals have both values.</Empty> :
          <Scatter points={pts} xLabel={mx?.label} yLabel={my?.short} xFmt={(v) => fmtM(x, v)} yFmt={(v) => fmtM(y, v)} fit={fit} refX={refX} refY={refY} density={density} onOpen={open} onSelect={setSelected} />}
      </ChartCard>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Animals plotted" value={pts.length.toLocaleString()} />
        <Stat label="Correlation (r)" value={Number.isFinite(r) ? r.toFixed(2) : "—"} sub={Math.abs(r) < 0.2 ? "little relationship" : Math.abs(r) < 0.5 ? "moderate" : "strong"} />
        <Stat label="Slope" value={fit ? fit.slope.toFixed(3) : "—"} sub={fit ? `${my?.short} per 1 ${mx?.short}` : undefined} />
        <Stat label="Flagged outliers" value={outliers.length} sub="ringed in black" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={sel.length ? `${sel.length} selected` : "Selection"} subtitle={sel.length ? "From the box you dragged" : "Drag a box on the chart to list those animals here."}>
          {sel.length ? <AnimalList rows={sel} cols={[x, y]} open={open} /> : <Empty>Nothing selected yet.</Empty>}
        </ChartCard>
        <ChartCard title="Outliers" subtitle="Furthest from the herd's joint pattern for these two traits. Great prospects, data errors, or both.">
          {outliers.length ? <AnimalList rows={outliers.slice(0, 40).map((o) => o.a)} cols={[x, y]} open={open} /> : <Empty>None at this threshold.</Empty>}
        </ChartCard>
      </div>
    </div>
  );
}

export function AnimalList({ rows, cols, open }: { rows: HA[]; cols: string[]; open: (id: string) => void }) {
  return (
    <div className="max-h-96 overflow-auto"><T><thead><tr><th>Animal</th><th>Born</th><th>Sire</th>{cols.map((c) => <th key={c}>{METRIC[c]?.short}</th>)}</tr></thead><tbody>
      {rows.map((a) => <tr key={a.id} className="cursor-pointer hover:bg-stone-50" onClick={() => open(a.id)}><td className="font-medium">{label(a)}<div className="text-xs text-stone-400">{a.reg_no}</div></td><td>{a.birth_date}</td><td className="text-xs">{a.sire_label}</td>{cols.map((c) => <td key={c} className="tabular-nums">{fmtM(c, val(a, c))}</td>)}</tr>)}
    </tbody></T></div>
  );
}

/* ============ 6. Correlation matrix ============ */
export function CorrBoard({ rows }: BoardProps) {
  const [set, setSet] = useState<"key" | "all">("key");
  const keys = set === "key" ? ["CED", "BW", "WW", "YW", "RADG", "DMI", "SC", "Doc", "HP", "CEM", "Milk", "MW", "CW", "Marb", "RE", "Fat", "$M", "$W", "$F", "$G", "$B", "$C"] : TRAITS.map((t) => t.key);
  const cols = useMemo(() => Object.fromEntries(keys.map((k) => [k, rows.map((a) => val(a, `epd:${k}`))])), [rows, keys.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const corr = (a: string, b: string) => { const xs: number[] = [], ys: number[] = []; cols[a].forEach((v, i) => { const w = cols[b][i]; if (v != null && w != null) { xs.push(v); ys.push(w); } }); return xs.length >= 10 ? pearson(xs, ys) : null; };
  const m = useMemo(() => Object.fromEntries(keys.flatMap((a) => keys.map((b) => [`${a}|${b}`, a === b ? 1 : corr(a, b)]))), [cols]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ChartCard title="How the EPDs move together in this herd" subtitle="Blue = rise together, red = one rises as the other falls. Hover for the plain-English read; click a cell to open it in the trait explorer."
      actions={<Seg value={set} onChange={setSet} options={[{ key: "key", label: "Key traits" }, { key: "all", label: "Every EPD" }]} />}
      csv={() => [["", ...keys], ...keys.map((a) => [a, ...keys.map((b) => (m[`${a}|${b}`] ?? NaN).toFixed(3))])]}>
      <Heatmap rows={keys.map((k) => ({ key: k, label: k }))} cols={keys.map((k) => ({ key: k, label: k }))} value={(a, b) => m[`${a}|${b}`] ?? null}
        color={(v) => diverge(v)} fmt={(v) => (Math.abs(v) < 0.05 ? "0" : v.toFixed(1).replace(/^(-?)0\./, "$1."))} cell={keys.length > 24 ? 26 : 34} rowLabelW={56}
        tip={(a, b, v) => <div className="mt-1 text-stone-700">r = {v.toFixed(2)} · {Math.abs(v) < 0.2 ? "close to independent" : v > 0 ? `selecting for ${a} tends to raise ${b}` : `selecting for ${a} tends to lower ${b}`}</div>}
        onCell={(a, b) => { if (a !== b) window.location.assign(`/analytics?d=explorer#${encodeURIComponent(`${a}|${b}`)}`); }} />
    </ChartCard>
  );
}

/* ============ 7. Then vs now ============ */
export function DistBoard({ herd, filters, refs }: BoardProps) {
  const ys = herd.map((a) => a.year!).filter(Boolean); const lo = Math.min(...ys), hi = Math.max(...ys);
  const [id, setId] = useState("epd:$B");
  const [a, setA] = useState<[number, number]>([Math.max(lo, hi - 14), Math.max(lo, hi - 10)]);
  const [b, setB] = useState<[number, number]>([hi - 2, hi]);
  const pool = herd.filter((x) => (filters.sex === "all" || x.sex === filters.sex) && (filters.assn === "all" || x.association === filters.assn));
  const va = pool.filter((x) => x.year! >= a[0] && x.year! <= a[1]).map((x) => val(x, id)).filter((v): v is number => v != null);
  const vb = pool.filter((x) => x.year! >= b[0] && x.year! <= b[1]).map((x) => val(x, id)).filter((v): v is number => v != null);
  const m = METRIC[id]; const refV = m?.kind === "epd" ? refs.non_parent_bulls?.[m.trait!] : m?.kind === "pct" ? 50 : undefined;
  const shift = mean(vb) - mean(va); const sd = sdev(va.concat(vb));
  const good = m?.dir ? shift * m.dir > 0 : null;
  return (
    <div className="space-y-4">
      <ChartCard title="Then vs now" subtitle={`${m?.label}. Compare any two windows of calf crops.`} actions={<MetricSelect value={id} onChange={setId} />}>
        <div className="flex flex-wrap gap-4">
          <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: SERIES[1] }} /><RangeSlider label="Then" min={lo} max={hi} value={a} onChange={setA} /></div>
          <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: SERIES[0] }} /><RangeSlider label="Now" min={lo} max={hi} value={b} onChange={setB} /></div>
        </div>
        {va.length && vb.length ? <Histogram groups={[{ key: "a", label: `${a[0]}–${a[1]}`, color: SERIES[1], values: va }, { key: "b", label: `${b[0]}–${b[1]}`, color: SERIES[0], values: vb }]}
          xFmt={(v) => fmtM(id, v)} xLabel={m?.short} height={300} refs={[...(refV != null ? [{ v: refV, label: "breed avg" }] : []), { v: mean(va), label: "then avg" }, { v: mean(vb), label: "now avg" }]} />
          : <Empty>One of the windows has no data.</Empty>}
      </ChartCard>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label={`Then · ${a[0]}–${a[1]}`} value={fmtM(id, mean(va))} sub={`${va.length} head · median ${fmtM(id, quantile(va, 0.5))}`} />
        <Stat label={`Now · ${b[0]}–${b[1]}`} value={fmtM(id, mean(vb))} sub={`${vb.length} head · median ${fmtM(id, quantile(vb, 0.5))}`} />
        <Stat label="Shift" value={`${shift >= 0 ? "+" : ""}${shift.toFixed(m?.decimals ?? 2)}`} sub={`${(shift / (sd || 1)).toFixed(2)} SD · ${good == null ? "" : good ? "favorable" : "unfavorable"}`} tone={good == null ? undefined : good ? "up" : "down"} />
        <Stat label="Now beats then" value={`${Math.round(probGreater(vb, va, m?.dir === -1) * 100)}%`} sub="chance a random 'now' calf is better than a random 'then' calf" />
      </div>
    </div>
  );
}
function probGreater(b: number[], a: number[], lowerBetter: boolean) {
  if (!a.length || !b.length) return NaN; const sa = [...a].sort((p, q) => p - q); let wins = 0;
  for (const v of b) { let lo = 0, hi = sa.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sa[mid] < v) lo = mid + 1; else hi = mid; } const below = lo; wins += lowerBetter ? sa.length - below : below; }
  return wins / (a.length * b.length);
}

/* ============ 8. Curve benders ============ */
export function BendersBoard({ rows, open }: BoardProps) {
  const [mode, setMode] = useState<"bwyw" | "cedww" | "mwmilk">("bwyw");
  const cfg = { bwyw: { lo: "BW", hi: "YW", title: "Light birth, big yearling weight" }, cedww: { lo: "CED", hi: "WW", title: "Calving ease with weaning weight" }, mwmilk: { lo: "MW", hi: "Milk", title: "Milk without mature size" } }[mode];
  const loSign = TRAIT[cfg.lo]?.dir === 1 ? 1 : -1; // CED: higher is better
  const data = rows.map((a) => ({ a, l: val(a, `epd:${cfg.lo}`), h: val(a, `epd:${cfg.hi}`) })).filter((d): d is { a: HA; l: number; h: number } => d.l != null && d.h != null);
  const fit = linfit(data.map((d) => d.l), data.map((d) => d.h));
  const sl = sdev(data.map((d) => d.l)) || 1, sh = sdev(data.map((d) => d.h)) || 1, ml = mean(data.map((d) => d.l)), mh = mean(data.map((d) => d.h));
  const scored = data.map((d) => ({ ...d, score: ((d.l - ml) / sl) * loSign + (d.h - mh) / sh, resid: fit ? d.h - (fit.intercept + fit.slope * d.l) : 0 })).sort((p, q) => q.score - p.score);
  const top = new Set(scored.slice(0, 25).map((s) => s.a.id));
  const pts: Pt[] = scored.map((s) => ({ id: s.a.id, x: s.l, y: s.h, color: top.has(s.a.id) ? SERIES[0] : OTHER, label: label(s.a), sub: `born ${s.a.birth_date} · sire ${s.a.sire_label ?? "?"}`, flag: top.has(s.a.id), size: top.has(s.a.id) ? 5 : 3 }));
  return (
    <div className="space-y-4">
      <ChartCard title={`Curve benders: ${cfg.title}`} subtitle="Animals that break the usual trade-off. Score = how far each is from the herd average on both traits, in the favorable direction."
        actions={<Seg value={mode} onChange={setMode} options={[{ key: "bwyw", label: "BW × YW" }, { key: "cedww", label: "CED × WW" }, { key: "mwmilk", label: "MW × Milk" }]} />}>
        <Scatter points={pts} xLabel={`${cfg.lo} EPD`} yLabel={`${cfg.hi} EPD`} xFmt={(v) => fmtM(`epd:${cfg.lo}`, v)} yFmt={(v) => fmtM(`epd:${cfg.hi}`, v)} fit={fit} onOpen={open} height={380} />
      </ChartCard>
      <ChartCard title="Top 25" subtitle="Blue and ringed on the chart above.">
        <T><thead><tr><th>#</th><th>Animal</th><th>Born</th><th>Sire</th><th>{cfg.lo}</th><th>{cfg.hi}</th><th>Score</th></tr></thead><tbody>
          {scored.slice(0, 25).map((s, i) => <tr key={s.a.id} className="cursor-pointer hover:bg-stone-50" onClick={() => open(s.a.id)}><td>{i + 1}</td><td className="font-medium">{label(s.a)}</td><td>{s.a.birth_date}</td><td className="text-xs">{s.a.sire_label}</td><td>{fmtM(`epd:${cfg.lo}`, s.l)}</td><td>{fmtM(`epd:${cfg.hi}`, s.h)}</td><td className="tabular-nums">{s.score.toFixed(2)}</td></tr>)}
        </tbody></T>
      </ChartCard>
    </div>
  );
}

