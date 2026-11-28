"use client";
import { useMemo, useState } from "react";
import { byYear, fmtM, label, mean, METRIC, pearson, val, type HA } from "@/lib/analytics";
import { ChartCard, Empty, Seg, SERIES, Stat, seq } from "@/components/viz/core";
import { LineChart } from "@/components/viz/LineChart";
import { HBars, Heatmap } from "@/components/viz/More";
import { Scatter } from "@/components/viz/Scatter";
import { MetricSelect, T, type BoardProps } from "./shared";

/* ============ 9. Cow herd profile ============ */
export function CowsBoard({ herd, byId, refs, open }: BoardProps) {
  const cows = herd.filter((a) => a.sex === "female" && a.owner === "HPG" && a.association === "AAA");
  const thisYear = Math.max(...herd.map((a) => a.year ?? 0));
  const calves = new Map<string, number>(); herd.forEach((a) => a.dam_id && calves.set(a.dam_id, (calves.get(a.dam_id) ?? 0) + 1));
  const lastCalf = new Map<string, number>(); herd.forEach((a) => a.dam_id && a.year && lastCalf.set(a.dam_id, Math.max(lastCalf.get(a.dam_id) ?? 0, a.year)));
  // "active" = still owned and either young (≤ 3 yrs) or calved in the last 2 years
  const active = cows.filter((c) => (c.year ?? 0) >= thisYear - 2 || (lastCalf.get(c.id) ?? 0) >= thisYear - 2);
  const ages = new Map<number, number>(); active.forEach((c) => { const age = thisYear - (c.year ?? thisYear); ages.set(age, (ages.get(age) ?? 0) + 1); });
  const ageItems = [...ages.entries()].sort((a, b) => a[0] - b[0]).map(([age, n]) => ({ key: String(age), label: age === 0 ? "Heifer calves" : `${age} yr old`, value: n, sub: `born ${thisYear - age}` }));
  const dams = refs.current_dams ?? {};
  const maternal = ["CED", "BW", "WW", "YW", "HP", "CEM", "Milk", "MW", "Teat", "UDDR", "Marb", "RE", "$EN", "$M", "$W", "$B"];
  const profile = maternal.map((k) => { const xs = active.map((c) => val(c, `pct:${k}`)).filter((v): v is number => v != null); return { k, beat: xs.length ? mean(xs) : NaN, own: mean(active.map((c) => val(c, `epd:${k}`)).filter((v): v is number => v != null)), breed: dams[k] }; }).filter((p) => Number.isFinite(p.beat));
  const avgAge = mean(active.map((c) => thisYear - (c.year ?? thisYear)));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Active females" value={active.length} sub="owned, and young or calved in the last 2 years" />
        <Stat label="Average age" value={`${avgAge.toFixed(1)} yr`} />
        <Stat label="Registered calves, all time" value={herd.filter((a) => a.dam_id && a.association === "AAA").length.toLocaleString()} />
        <Stat label="Avg calves per producing dam" value={mean([...calves.values()]).toFixed(1)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Age structure of the cow herd" subtitle="Heads per age. A healthy herd has a steady replacement pipeline and not too many old cows.">
          {ageItems.length ? <HBars items={ageItems} fmt={(v) => String(v)} max={20} /> : <Empty>No active females in the data.</Empty>}
        </ChartCard>
        <ChartCard title="Cow herd vs the breed" subtitle="Average share of the Angus breed the active cows beat, by trait. 50% = breed average.">
          <HBars items={profile.map((p) => ({ key: p.k, label: `${p.k}`, sub: `avg ${fmtM(`epd:${p.k}`, p.own)}${p.breed != null ? ` · breed dams ${fmtM(`epd:${p.k}`, p.breed)}` : ""}`, value: p.beat - 50, color: p.beat >= 50 ? SERIES[0] : SERIES[7] }))}
            fmt={(v) => `${Math.round(v + 50)}%`} max={20} />
          <div className="text-[11px] text-stone-400">Bars run from the breed average (center): right = better than breed, left = behind.</div>
        </ChartCard>
      </div>
      <ChartCard title="Females by birth year" subtitle="Still owned vs sold or transferred out">
        <LineChart height={240} yFmt={(v) => String(Math.round(v))} series={[
          { key: "own", label: "Still at HPG", color: SERIES[0], points: countBy(cows.concat([]), (a) => a.year).map(([x, y]) => ({ x, y })) },
          { key: "gone", label: "Sold / transferred", color: SERIES[1], points: countBy(herd.filter((a) => a.sex === "female" && a.owner !== "HPG"), (a) => a.year).map(([x, y]) => ({ x, y })) }]} />
      </ChartCard>
      <TopCows herd={herd} byId={byId} open={open} />
    </div>
  );
}
function countBy(rows: HA[], f: (a: HA) => number | null | undefined) { const m = new Map<number, number>(); rows.forEach((a) => { const k = f(a); if (k != null) m.set(k, (m.get(k) ?? 0) + 1); }); return [...m.entries()].sort((a, b) => a[0] - b[0]); }

/* ============ 10. Dam productivity ============ */
function TopCows({ herd, byId, open }: { herd: HA[]; byId: Map<string, HA>; open: (id: string) => void }) {
  const [metric, setMetric] = useState("perf:WN Ratio");
  const byDam = useMemo(() => {
    const g = new Map<string, HA[]>(); herd.forEach((a) => a.dam_id && (g.get(a.dam_id) ?? g.set(a.dam_id, []).get(a.dam_id)!).push(a));
    const self = byId;
    const all = herd.map((k) => val(k, metric)).filter((v): v is number => v != null); const mu = mean(all); const K = 2;
    // rank on a shrunken average so a cow with 2 lucky calves doesn't outrank a proven 8-calf cow
    return [...g.entries()].map(([id, kids]) => { const xs = kids.map((k) => val(k, metric)).filter((v): v is number => v != null); const sum = xs.reduce((a, b) => a + b, 0); return { id, dam: self.get(id), kids, n: xs.length, avg: xs.length ? sum / xs.length : NaN, score: (sum + K * mu) / (xs.length + K) }; })
      .filter((d) => d.dam && d.n >= 2).sort((a, b) => (METRIC[metric]?.dir === -1 ? a.score - b.score : b.score - a.score));
  }, [herd, byId, metric]);
  const pts = byDam.map((d) => ({ id: d.id, x: val(d.dam!, "epd:$M") ?? NaN, y: d.avg, color: seq(0.3 + Math.min(0.7, d.n / 12)), label: label(d.dam!), sub: `${d.n} calves measured`, size: 3 + Math.min(5, d.n / 2) })).filter((p) => Number.isFinite(p.x));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="Most productive cows" subtitle={`Ranked by their calves\u2019 average, weighted so cows with more calves count for more (2+ calves). Measure: ${METRIC[metric]?.label}.`} actions={<MetricSelect value={metric} onChange={setMetric} kinds={["perf", "epd"]} className="max-w-56" />}>
        <div className="max-h-[420px] overflow-auto"><T><thead><tr><th>Cow</th><th>Born</th><th>Calves</th><th>Calf avg</th><th>Her $M</th></tr></thead><tbody>
          {byDam.slice(0, 50).map((d) => <tr key={d.id} className="cursor-pointer hover:bg-stone-50" onClick={() => open(d.id)}><td className="font-medium">{label(d.dam!)}</td><td>{d.dam!.birth_date}</td><td>{d.n}</td><td className="tabular-nums">{fmtM(metric, d.avg)}</td><td>{fmtM("epd:$M", val(d.dam!, "epd:$M"))}</td></tr>)}
        </tbody></T></div>
      </ChartCard>
      <ChartCard title="Does her paper match her calves?" subtitle="Each dot is a cow: her own $M EPD vs how her calves actually performed. Bigger, darker dots have more calves.">
        {pts.length > 3 ? <Scatter points={pts} xLabel="Cow's $M" yLabel={`Calf avg ${METRIC[metric]?.short}`} xFmt={(v) => fmtM("epd:$M", v)} yFmt={(v) => fmtM(metric, v)} height={360} onOpen={open} /> : <Empty>Not enough cows with measured calves.</Empty>}
      </ChartCard>
    </div>
  );
}
export function DamsBoard({ rows, byId, open }: BoardProps) { return <TopCows herd={rows} byId={byId} open={open} />; }

/* ============ 11. Sire usage over time ============ */
export function SireUseBoard({ rows, byId, setFilters, filters }: BoardProps) {
  const [topN, setTopN] = useState(25);
  const years = [...new Set(rows.map((a) => a.year!).filter(Boolean))].sort();
  const counts = new Map<string, Map<number, number>>();
  rows.forEach((a) => { if (!a.sire_id || !a.year) return; const m = counts.get(a.sire_id) ?? counts.set(a.sire_id, new Map()).get(a.sire_id)!; m.set(a.year, (m.get(a.year) ?? 0) + 1); });
  const sires = [...counts.entries()].map(([id, m]) => ({ id, total: [...m.values()].reduce((x, y) => x + y, 0), first: Math.min(...m.keys()) })).sort((a, b) => b.total - a.total).slice(0, topN).sort((a, b) => a.first - b.first);
  const max = Math.max(1, ...sires.flatMap((s) => [...counts.get(s.id)!.values()]));
  const share = years.map((y) => { const tot = rows.filter((a) => a.year === y && a.sire_id).length; const top = Math.max(0, ...[...counts.values()].map((m) => m.get(y) ?? 0)); return { x: y, y: tot ? (top / tot) * 100 : null, n: tot }; });
  const distinct = years.map((y) => ({ x: y, y: new Set(rows.filter((a) => a.year === y && a.sire_id).map((a) => a.sire_id)).size }));
  return (
    <div className="space-y-4">
      <ChartCard title="Which bulls sired each calf crop" subtitle="Calves per sire per birth year, sires in order of first use. Click a cell to filter every board to that sire."
        actions={<Seg value={String(topN) as "25"} onChange={(v) => setTopN(+v)} options={[{ key: "15", label: "Top 15" }, { key: "25", label: "Top 25" }, { key: "50", label: "Top 50" }] as never} />}>
        {sires.length ? <Heatmap rows={sires.map((s) => ({ key: s.id, label: byId.get(s.id)?.name ?? "Unknown" }))} cols={years.map((y) => ({ key: String(y), label: String(y) }))}
          value={(s, y) => counts.get(s)?.get(+y) ?? null} color={(v) => seq(0.15 + 0.85 * (v / max))} fmt={(v) => String(v)} cell={years.length > 18 ? 28 : 32} rowLabelW={170}
          tip={(s, y, v) => <div>{v} calves in {y}</div>} onCell={(s) => setFilters({ ...filters, sires: [s] })} /> : <Empty>No sire data.</Empty>}
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Sires used per year" subtitle="More sires = more genetic diversity; fewer = more uniform calf crops.">
          <LineChart height={220} yFmt={(v) => String(Math.round(v))} series={[{ key: "n", label: "Distinct sires", color: SERIES[0], points: distinct }]} />
        </ChartCard>
        <ChartCard title="Reliance on the #1 sire" subtitle="Share of each calf crop from that year's most-used bull.">
          <LineChart height={220} yFmt={(v) => `${Math.round(v)}%`} series={[{ key: "s", label: "Top sire share", color: SERIES[1], points: share, fmt: (v) => `${Math.round(v)}%` }]} />
        </ChartCard>
      </div>
    </div>
  );
}

/* ============ 12. Sire progeny comparison ============ */
export function SireProgBoard({ rows, byId, open }: BoardProps) {
  const [id, setId] = useState("perf:WN Ratio");
  const [minN, setMinN] = useState(5);
  const g = new Map<string, number[]>(); rows.forEach((a) => { const v = val(a, id); if (a.sire_id && v != null) (g.get(a.sire_id) ?? g.set(a.sire_id, []).get(a.sire_id)!).push(v); });
  const herdAvg = mean(rows.map((a) => val(a, id)).filter((v): v is number => v != null));
  const dir = METRIC[id]?.dir ?? 1;
  const items = [...g.entries()].filter(([, xs]) => xs.length >= minN).map(([s, xs]) => ({ key: s, label: byId.get(s)?.name ?? "Unknown", value: mean(xs) - herdAvg, sub: `n=${xs.length}`, n: xs.length, avg: mean(xs) }))
    .sort((a, b) => (dir === -1 ? a.value - b.value : b.value - a.value)).map((it) => ({ ...it, color: (dir === -1 ? -it.value : it.value) >= 0 ? SERIES[0] : SERIES[7] }));
  // sire's own EPD vs progeny average (does the bull deliver?)
  const trait = METRIC[id]?.kind === "perf" ? ({ "perf:WN Ratio": "WW", "perf:WN Adj WT": "WW", "perf:YR Ratio": "YW", "perf:YR Adj WT": "YW", "perf:Birth Wt": "BW", "perf:USND Adj PCT IMF": "Marb", "perf:USND Adj Ribeye": "RE", "perf:YR Adj SC": "SC" } as Record<string, string>)[id] : METRIC[id]?.trait;
  const pts = trait ? items.map((it) => ({ id: it.key, x: val(byId.get(it.key)!, `epd:${trait}`) ?? NaN, y: it.avg, color: SERIES[0], label: it.label, sub: `${it.n} progeny`, size: 3 + Math.min(6, it.n / 4) })).filter((p) => Number.isFinite(p.x)) : [];
  const r = pts.length > 3 ? pearson(pts.map((p) => p.x), pts.map((p) => p.y)) : NaN;
  return (
    <div className="space-y-4">
      <ChartCard title="Sire progeny comparison" subtitle={`How each sire's calves compare to the herd average on ${METRIC[id]?.label}. Bars: progeny average minus herd average.`}
        actions={<><MetricSelect value={id} onChange={setId} className="max-w-60" /><select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={minN} onChange={(e) => setMinN(+e.target.value)}>{[3, 5, 10, 20].map((n) => <option key={n} value={n}>{n}+ calves</option>)}</select></>}>
        {items.length ? <HBars items={items} fmt={(v) => `${v >= 0 ? "+" : ""}${v.toFixed((METRIC[id]?.decimals ?? 1) + 1)}`} max={40} onClick={(k) => open(k)} /> : <Empty>No sires with enough calves.</Empty>}
      </ChartCard>
      {trait && pts.length > 3 && (
        <ChartCard title={`Does the bull's ${trait} EPD show up in his calves?`} subtitle={`Each dot is a sire: his own ${trait} EPD vs his calves' average. r = ${r.toFixed(2)}.`}>
          <Scatter points={pts} xLabel={`Sire ${trait} EPD`} yLabel={`Progeny avg ${METRIC[id]?.short}`} xFmt={(v) => fmtM(`epd:${trait}`, v)} yFmt={(v) => fmtM(id, v)} height={340} onOpen={open} />
        </ChartCard>
      )}
    </div>
  );
}

/* ============ 13. Genomics & accuracy ============ */
export function GenomicsBoard({ rows }: BoardProps) {
  const years = [...new Set(rows.map((a) => a.year!).filter(Boolean))].sort();
  const pctG = years.map((y) => { const c = rows.filter((a) => a.year === y); return { x: y, y: c.length ? (c.filter((a) => a.genomic).length / c.length) * 100 : null, n: c.length }; });
  const accTraits = ["CED", "WW", "YW", "Marb", "Milk"];
  const acc = accTraits.map((k, i) => ({ key: k, label: k, color: SERIES[i], points: byYear(rows, `acc:${k}`).filter((s) => s.n >= 3).map((s) => ({ x: s.year, y: s.mean, n: s.n })) }));
  const types = new Map<string, number>(); rows.forEach((a) => { const t = String(a.eval?.perf?.["Genomic Type"] ?? "").trim(); if (t) types.set(t, (types.get(t) ?? 0) + 1); });
  const g = rows.filter((a) => a.genomic), ng = rows.filter((a) => !a.genomic);
  const accG = mean(g.map((a) => val(a, "acc:WW")).filter((v): v is number => v != null)), accN = mean(ng.map((a) => val(a, "acc:WW")).filter((v): v is number => v != null));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Genomic-tested" value={g.length.toLocaleString()} sub={`${Math.round((g.length / Math.max(1, rows.length)) * 100)}% of animals in view`} />
        <Stat label="WW accuracy, tested" value={Number.isFinite(accG) ? accG.toFixed(2) : "—"} />
        <Stat label="WW accuracy, not tested" value={Number.isFinite(accN) ? accN.toFixed(2) : "—"} />
        <Stat label="Test types" value={types.size} sub={[...types.entries()].map(([t, n]) => `${t} ${n}`).join(" · ")} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Share of each calf crop genomic-tested"><LineChart height={240} yFmt={(v) => `${Math.round(v)}%`} series={[{ key: "g", label: "Tested", color: SERIES[2], points: pctG, fmt: (v) => `${Math.round(v)}%` }]} /></ChartCard>
        <ChartCard title="EPD accuracy by birth year" subtitle="Younger animals have lower accuracy until they have progeny; genomic testing lifts it early."><LineChart height={240} yFmt={(v) => v.toFixed(2)} series={acc} /></ChartCard>
      </div>
    </div>
  );
}

