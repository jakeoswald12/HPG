"use client";
import { useMemo, useState } from "react";
import { byYear, fmtM, linfit, METRIC, PERF_FIELDS, sdev, traitLabel, val, type HA } from "@/lib/analytics";
import { TRAIT } from "@/lib/traits";
import { ChartCard, Empty, Legend, Seg, SERIES, Stat, useSlots } from "@/components/viz/core";
import { LineChart, type LineSeries } from "@/components/viz/LineChart";
import { Strip } from "@/components/viz/More";
import { MetricSelect, T, TraitPicker, type BoardProps } from "./shared";

const MIN_N = 3;
type Mode = "index" | "standing" | "raw";
type Band = "none" | "iqr" | "p1090";

/* ============ 1. Genetic trend: many EPDs on one chart ============ */
export function TrendBoard({ rows, refs }: BoardProps) {
  const [traits, setTraits] = useState<string[]>(["CED", "BW", "WW", "YW", "Marb", "$B"]);
  const [mode, setMode] = useState<Mode>("index");
  const [stat, setStat] = useState<"mean" | "median">("mean");
  const [band, setBand] = useState<Band>("none");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [xDom, setXDom] = useState<[number, number] | null>(null);
  const color = useSlots(traits);
  const ref = refs.non_parent_bulls ?? {};

  const perTrait = useMemo(() => Object.fromEntries(traits.map((k) => {
    const id = mode === "standing" ? `pct:${k}` : `epd:${k}`;
    return [k, byYear(rows, id).filter((s) => s.n >= MIN_N)];
  })), [rows, traits, mode]);

  const series: LineSeries[] = traits.filter((k) => !hidden.has(k)).map((k) => {
    const ys = perTrait[k] ?? [];
    const pick = (s: (typeof ys)[number]) => (stat === "mean" ? s.mean : s.median);
    const lo = (s: (typeof ys)[number]) => (band === "iqr" ? s.q1 : band === "p1090" ? s.p10 : null);
    const hi = (s: (typeof ys)[number]) => (band === "iqr" ? s.q3 : band === "p1090" ? s.p90 : null);
    if (mode === "index") {
      const base = ys[0] ? pick(ys[0]) : 0;
      const all = rows.map((a) => val(a, `epd:${k}`)).filter((v): v is number => v != null);
      const s = sdev(all) || 1; const sign = TRAIT[k]?.dir === -1 ? -1 : 1;
      const z = (v: number | null) => (v == null ? null : ((v - base) / s) * sign);
      return { key: k, label: k, color: color(k), points: ys.map((p) => ({ x: p.year, y: z(pick(p)), lo: z(sign === 1 ? lo(p) : hi(p)), hi: z(sign === 1 ? hi(p) : lo(p)), n: p.n })), fmt: (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)} SD` };
    }
    return { key: k, label: k, color: color(k), points: ys.map((p) => ({ x: p.year, y: pick(p), lo: lo(p), hi: hi(p), n: p.n })), fmt: (v: number) => fmtM(mode === "standing" ? `pct:${k}` : `epd:${k}`, v) };
  });

  const rates = traits.map((k) => {
    const ys = (perTrait[k] ?? []); const fit = linfit(ys.map((s) => s.year), ys.map((s) => s.mean));
    const first = ys[0], last = ys[ys.length - 1];
    const dir = TRAIT[k]?.dir ?? 0; const slope = fit?.slope ?? NaN;
    const good = dir === 0 || !Number.isFinite(slope) ? null : slope * dir > 0;
    return { k, slope, first, last, good };
  });

  const csv = () => [["trait", "birth_year", "n", "mean", "median", "q1", "q3", "p10", "p90"], ...traits.flatMap((k) => (perTrait[k] ?? []).map((s) => [k, String(s.year), String(s.n), ...[s.mean, s.median, s.q1, s.q3, s.p10, s.p90].map((v) => v.toFixed(3))]))];

  return (
    <div className="space-y-4">
      <ChartCard title="Genetic trend by birth year"
        subtitle={mode === "index" ? "Change since the first year shown, in herd standard deviations. Up = better for every trait (BW is flipped so lower birth weight plots as progress)." : mode === "standing" ? "Average breed standing: the share of the Angus breed each year's calves beat on that EPD (AAA percentile ranks)." : "Raw EPD values, one chart per trait so each keeps its own scale."}
        csv={csv}
        actions={<>
          <Seg value={mode} onChange={setMode} options={[{ key: "index", label: "Progress (SD)" }, { key: "standing", label: "Breed standing" }, { key: "raw", label: "Raw EPDs" }]} />
          <Seg value={stat} onChange={setStat} options={[{ key: "mean", label: "Mean" }, { key: "median", label: "Median" }]} />
          <Seg value={band} onChange={setBand} options={[{ key: "none", label: "No band" }, { key: "iqr", label: "Middle 50%" }, { key: "p1090", label: "10th–90th" }]} />
        </>}
        table={<T><thead><tr><th>Trait</th><th>Years</th><th>First</th><th>Latest</th><th>Change / yr</th><th /></tr></thead><tbody>
          {rates.map((r) => <tr key={r.k}><td>{r.k} <span className="text-stone-400">{traitLabel(r.k)}</span></td><td>{r.first?.year}–{r.last?.year}</td><td>{fmtM(`epd:${r.k}`, r.first?.mean)}</td><td>{fmtM(`epd:${r.k}`, r.last?.mean)}</td><td>{Number.isFinite(r.slope) ? r.slope.toFixed(3) : "—"}</td><td>{r.good == null ? "" : r.good ? "favorable" : "unfavorable"}</td></tr>)}
        </tbody></T>}>
        <TraitPicker value={traits} onChange={(v) => { setTraits(v); setHidden(new Set()); }} color={color} />
        {!traits.length ? <Empty>Pick at least one EPD.</Empty> : mode === "raw" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {traits.map((k) => {
              const s = series.find((x) => x.key === k); if (!s) return null;
              return (
                <div key={k} className="rounded-lg border border-stone-100 p-2">
                  <div className="mb-1 flex items-baseline justify-between text-sm"><span className="font-semibold">{k} <span className="font-normal text-stone-500">{traitLabel(k)}</span></span><span className="text-xs text-stone-400">{TRAIT[k]?.dir === 1 ? "higher is better" : TRAIT[k]?.dir === -1 ? "lower is better" : ""}</span></div>
                  <LineChart series={[s]} height={200} yFmt={(v) => fmtM(`epd:${k}`, v)} xDomain={xDom} onXDomain={setXDom} refs={ref[k] != null ? [{ y: ref[k], label: "Breed avg (non-parent bulls)" }] : []} />
                </div>
              );
            })}
          </div>
        ) : (
          <>
            <Legend items={traits.map((k) => ({ key: k, label: `${k} · ${traitLabel(k)}`, color: color(k) }))} hidden={hidden} onToggle={(k) => setHidden((h) => { const n = new Set(h); if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
            <LineChart series={series} height={380} xDomain={xDom} onXDomain={setXDom} yZero={mode === "index"} yFmt={(v) => (mode === "index" ? `${v >= 0 ? "+" : ""}${v.toFixed(1)}` : `${Math.round(v)}%`)}
              yLabel={mode === "index" ? "Progress since start (SD)" : "Breed beaten (%)"} refs={mode === "standing" ? [{ y: 50, label: "Breed average" }] : []} />
          </>
        )}
      </ChartCard>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rates.slice(0, 8).map((r) => (
          <Stat key={r.k} label={`${r.k} · ${r.first?.year ?? "—"} → ${r.last?.year ?? "—"}`} value={`${fmtM(`epd:${r.k}`, r.first?.mean)} → ${fmtM(`epd:${r.k}`, r.last?.mean)}`}
            sub={Number.isFinite(r.slope) ? `${r.slope >= 0 ? "+" : ""}${r.slope.toFixed((TRAIT[r.k]?.decimals ?? 2) + 1)} per year · ${r.good == null ? "direction depends on program" : r.good ? "moving the right way" : "moving the wrong way"}` : "not enough data"}
            tone={r.good == null ? undefined : r.good ? "up" : "down"} />
        ))}
      </div>
    </div>
  );
}

/* ============ 2. Spread & uniformity ============ */
export function SpreadBoard({ rows, refs, open }: BoardProps) {
  const [id, setId] = useState("epd:WW");
  const m = METRIC[id];
  const years = [...new Set(rows.map((a) => a.year!).filter(Boolean))].sort();
  const cats = years.map((y) => ({ key: String(y), label: String(y).slice(2).padStart(2, "0").replace(/^/, "'"), pts: rows.filter((a) => a.year === y).map((a) => ({ id: a.id, v: val(a, id)!, label: `${a.name ?? a.tattoo ?? ""} · ${a.sex === "bull" ? "bull" : "female"}` })).filter((p) => p.v != null) })).filter((c) => c.pts.length);
  const ys = byYear(rows, id).filter((s) => s.n >= MIN_N);
  const ref = m?.trait && m.kind === "epd" ? refs.non_parent_bulls?.[m.trait] : m?.kind === "pct" ? 50 : undefined;
  return (
    <div className="space-y-4">
      <ChartCard title="Every animal, every year" subtitle={`${m?.label} · ${m?.dir === 1 ? "higher is better" : m?.dir === -1 ? "lower is better" : ""}`} actions={<MetricSelect value={id} onChange={setId} />}
        csv={() => [["year", "n", "mean", "sd", "q1", "median", "q3"], ...ys.map((s) => [s.year, s.n, s.mean, s.sd, s.q1, s.median, s.q3].map(String))]}>
        {cats.length ? <Strip cats={cats} height={380} yFmt={(v) => fmtM(id, v)} yLabel={m?.short} onOpen={open} refY={ref != null ? { v: ref, label: m?.kind === "pct" ? "Breed average" : "Breed avg" } : undefined} /> : <Empty>No values for this trait in the current filter.</Empty>}
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Uniformity" subtitle="Standard deviation within each calf crop. A falling line means a more consistent, predictable product.">
          <LineChart series={[{ key: "sd", label: "Spread (SD)", color: SERIES[0], points: ys.map((s) => ({ x: s.year, y: s.sd, n: s.n })) }]} height={240} yFmt={(v) => v.toFixed(m?.decimals ?? 2)} />
        </ChartCard>
        <ChartCard title="Top and bottom of each crop" subtitle="10th percentile, median and 90th percentile. Watch the bottom end come up as culling works.">
          <LineChart height={240} yFmt={(v) => fmtM(id, v)} series={[
            { key: "p90", label: "90th pct", color: SERIES[0], points: ys.map((s) => ({ x: s.year, y: s.p90, n: s.n })) },
            { key: "med", label: "Median", color: SERIES[1], points: ys.map((s) => ({ x: s.year, y: s.median, n: s.n })) },
            { key: "p10", label: "10th pct", color: SERIES[2], points: ys.map((s) => ({ x: s.year, y: s.p10, n: s.n })) }]} />
        </ChartCard>
      </div>
    </div>
  );
}

/* ============ 3. Breed standing ladder ============ */
export function StandingBoard({ rows }: BoardProps) {
  const [k, setK] = useState("$B");
  const years = [...new Set(rows.map((a) => a.year!).filter(Boolean))].sort();
  const tiers = [{ key: "t10", label: "Top 10% of breed", cut: 10 }, { key: "t25", label: "Top 25%", cut: 25 }, { key: "t50", label: "Top half", cut: 50 }];
  const share = (y: number, cut: number) => { const xs = rows.filter((a) => a.year === y).map((a) => a.eval?.pct?.[k]).filter((v): v is number => v != null); return xs.length >= MIN_N ? { y: (xs.filter((r) => Number(r) <= cut).length / xs.length) * 100, n: xs.length } : null; };
  const series: LineSeries[] = tiers.map((t, i) => ({ key: t.key, label: t.label, color: SERIES[i], points: years.map((y) => { const s = share(y, t.cut); return { x: y, y: s?.y ?? null, n: s?.n }; }), fmt: (v) => `${Math.round(v)}%` }));
  const latest = [...years].reverse().find((y) => share(y, 50));
  const all = rows.filter((a) => a.year === latest);
  const traitsRank = Object.keys(TRAIT).map((t) => { const xs = all.map((a) => a.eval?.pct?.[t]).filter((v): v is number => v != null); return { t, n: xs.length, top25: xs.length ? (xs.filter((r) => Number(r) <= 25).length / xs.length) * 100 : NaN }; }).filter((r) => r.n >= MIN_N).sort((a, b) => b.top25 - a.top25);
  return (
    <div className="space-y-4">
      <ChartCard title="How much of each calf crop ranks in the breed's elite" subtitle={`${k} · ${traitLabel(k)}. Uses AAA percentile ranks, so this is HPG against the whole Angus breed.`}
        actions={<select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={k} onChange={(e) => setK(e.target.value)}>{Object.keys(TRAIT).map((t) => <option key={t} value={t}>{t} — {traitLabel(t)}</option>)}</select>}>
        <LineChart series={series} height={340} yFmt={(v) => `${Math.round(v)}%`} yLabel="Share of calf crop" refs={[{ y: 25, label: "25% = breed-average share in top 25%" }]} />
      </ChartCard>
      <ChartCard title={`Where the ${latest ?? ""} calf crop is strongest`} subtitle="Share of the latest crop in the breed's top 25%, by trait. Breed-average herd would sit at 25%.">
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {traitsRank.map((r) => (
            <button key={r.t} type="button" onClick={() => setK(r.t)} className="flex items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-stone-50">
              <span className="w-12 font-semibold">{r.t}</span>
              <span className="relative h-3 flex-1 rounded bg-stone-100"><span className="absolute left-0 top-0 h-3 rounded" style={{ width: `${Math.min(100, r.top25)}%`, background: r.top25 >= 25 ? SERIES[0] : SERIES[7] }} /><span className="absolute top-[-2px] h-4 w-px bg-stone-700" style={{ left: "25%" }} /></span>
              <span className="w-10 text-right tabular-nums">{Math.round(r.top25)}%</span>
            </button>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}

/* ============ 4. Measured performance (phenotypes) ============ */
export function PhenoBoard({ rows }: BoardProps) {
  const [split, setSplit] = useState<"none" | "sex">("sex");
  const [stat, setStat] = useState<"mean" | "median">("mean");
  const [xDom, setXDom] = useState<[number, number] | null>(null);
  const groups: { key: string; label: string; f: (a: HA) => boolean }[] = split === "sex" ? [{ key: "bull", label: "Bulls", f: (a) => a.sex === "bull" }, { key: "female", label: "Females", f: (a) => a.sex === "female" }] : [{ key: "all", label: "All", f: () => true }];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2"><Seg value={split} onChange={setSplit} options={[{ key: "sex", label: "Bulls vs females" }, { key: "none", label: "Combined" }]} /><Seg value={stat} onChange={setStat} options={[{ key: "mean", label: "Mean" }, { key: "median", label: "Median" }]} /></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {PERF_FIELDS.map((p) => {
          const id = `perf:${p.key}`;
          const series: LineSeries[] = groups.map((g, i) => ({ key: g.key, label: g.label, color: SERIES[i], points: byYear(rows.filter(g.f), id).filter((s) => s.n >= MIN_N).map((s) => ({ x: s.year, y: stat === "mean" ? s.mean : s.median, n: s.n })) }));
          if (!series.some((s) => s.points.length)) return null;
          return (
            <ChartCard key={p.key} title={p.label} subtitle={p.dir === 1 ? "higher is better" : p.dir === -1 ? "lower is better" : undefined}>
              <LineChart series={series} height={200} xDomain={xDom} onXDomain={setXDom} yFmt={(v) => v.toFixed(p.decimals)} />
            </ChartCard>
          );
        })}
      </div>
      <p className="text-xs text-stone-500">These are the actual weights and scans HPG reported to AAA, adjusted to a standard age. Ratios compare each calf to its own contemporary group (100 = group average).</p>
    </div>
  );
}

