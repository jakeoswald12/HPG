"use client";
import { useEffect, useMemo, useState } from "react";
import { fmtM, label, loadSnapshots, mean, median, traitLabel, val, type HA } from "@/lib/analytics";
import { TRAIT, type Eval } from "@/lib/traits";
import { ChartCard, Empty, Seg, SERIES, Stat, useSlots } from "@/components/viz/core";
import { LineChart, type LineSeries } from "@/components/viz/LineChart";
import { HBars, Strip } from "@/components/viz/More";
import { T, type BoardProps } from "./shared";

const PROFILE = ["CED", "BW", "WW", "YW", "RADG", "DMI", "SC", "Doc", "HP", "CEM", "Milk", "MW", "CW", "Marb", "RE", "Fat", "$EN", "$M", "$W", "$F", "$G", "$B", "$C"];
const TABLE_COLS = ["CED", "BW", "WW", "YW", "Milk", "Marb", "RE", "$M", "$W", "$B", "$C"];

/** Default sale group for the February sale of year S: bulls born Aug 1 (S-2) – Jul 31 (S-1) = fall calves + the following spring. */
const window4 = (s: number): [string, string] => [`${s - 2}-08-01`, `${s - 1}-07-31`];
function nextSale() { const d = new Date(); return d.getMonth() >= 2 ? d.getFullYear() + 1 : d.getFullYear(); }
export function useSaleGroup(herd: HA[]) {
  const [sale, setSale] = useState(nextSale());
  const [range, setRange] = useState<[string, string]>(window4(nextSale()));
  const [onlyOwned, setOnlyOwned] = useState(false);
  const bulls = useMemo(() => herd.filter((a) => a.sex === "bull" && a.association === "AAA" && a.birth_date && a.birth_date >= range[0] && a.birth_date <= range[1] && (!onlyOwned || a.owner === "HPG")), [herd, range, onlyOwned]);
  const controls = (
    <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 text-sm">
      <label className="flex items-center gap-2"><span className="text-xs font-semibold uppercase text-stone-500">Sale</span>
        <select className="rounded-md border px-2 py-1.5" value={sale} onChange={(e) => { const s = +e.target.value; setSale(s); setRange(window4(s)); }}>
          {Array.from({ length: 12 }, (_, i) => nextSale() - i).map((s) => <option key={s} value={s}>February {s}</option>)}
        </select></label>
      <label className="flex items-center gap-2"><span className="text-xs font-semibold uppercase text-stone-500">Born from</span><input type="date" className="rounded-md border px-2 py-1" value={range[0]} onChange={(e) => setRange([e.target.value, range[1]])} /></label>
      <label className="flex items-center gap-2"><span className="text-xs font-semibold uppercase text-stone-500">to</span><input type="date" className="rounded-md border px-2 py-1" value={range[1]} onChange={(e) => setRange([range[0], e.target.value])} /></label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={onlyOwned} onChange={(e) => setOnlyOwned(e.target.checked)} />Only bulls AAA still shows as HPG-owned</label>
      <span className="ml-auto text-stone-500">{bulls.length} bulls</span>
    </div>
  );
  return { sale, bulls, controls };
}

/* ============ 14. Sale bull lineup ============ */
export function LineupBoard({ herd, byId, refs, open }: BoardProps) {
  const { sale, bulls, controls } = useSaleGroup(herd);
  const [sort, setSort] = useState("$B");
  const [q, setQ] = useState("");
  const cats = PROFILE.map((k) => ({ key: k, label: k, pts: bulls.map((b) => ({ id: b.id, v: val(b, `pct:${k}`)!, label: `${label(b)} · ${fmtM(`epd:${k}`, val(b, `epd:${k}`))}` })).filter((p) => p.v != null) })).filter((c) => c.pts.length);
  const sires = new Map<string, HA[]>(); bulls.forEach((b) => b.sire_id && (sires.get(b.sire_id) ?? sires.set(b.sire_id, []).get(b.sire_id)!).push(b));
  const sireItems = [...sires.entries()].map(([id, bs]) => ({ key: id, label: byId.get(id)?.name ?? "Unknown", value: bs.length, sub: `avg $B ${fmtM("epd:$B", mean(bs.map((b) => val(b, "epd:$B")).filter((v): v is number => v != null)))}` })).sort((a, b) => b.value - a.value);
  const elite = (k: string, cut: number) => bulls.filter((b) => (b.eval?.pct?.[k] ?? 101) <= cut).length;
  const dir = TRAIT[sort]?.dir === -1 ? 1 : -1;
  const list = bulls.filter((b) => !q || [b.name, b.tattoo, b.reg_no, b.sire_label].some((s) => (s ?? "").toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => dir * ((val(a, `epd:${sort}`) ?? -1e9 * dir) - (val(b, `epd:${sort}`) ?? -1e9 * dir)));
  // Year-over-year: each past offering's median for a trait
  const [trendK, setTrendK] = useState("$B");
  const yoy = Array.from({ length: 12 }, (_, i) => sale - 11 + i).map((s) => { const [a, b] = window4(s); const g = herd.filter((x) => x.sex === "bull" && x.association === "AAA" && x.birth_date && x.birth_date >= a && x.birth_date <= b); const xs = g.map((x) => val(x, `epd:${trendK}`)).filter((v): v is number => v != null); return { x: s, y: xs.length >= 5 ? median(xs) : null, n: xs.length }; });
  const ref = refs.non_parent_bulls ?? {};
  return (
    <div className="space-y-4">
      {controls}
      {!bulls.length ? <Empty>No bulls born in that window yet.</Empty> : <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Bulls in the group" value={bulls.length} sub={`${sires.size} sires represented`} />
          <Stat label="Breed top 10% $B" value={elite("$B", 10)} sub={`${Math.round((elite("$B", 10) / bulls.length) * 100)}% of the group`} />
          <Stat label="Breed top 25% CED" value={elite("CED", 25)} />
          <Stat label="Breed top 25% $M" value={elite("$M", 25)} />
          <Stat label="Genomic-tested" value={bulls.filter((b) => b.genomic).length} sub="higher-accuracy EPDs" />
        </div>
        <ChartCard title={`February ${sale} offering: where every bull ranks in the breed`} subtitle="Each dot is one bull; height = share of the Angus breed he beats on that trait. Box = middle half of the group. Dashed line = breed average.">
          <Strip cats={cats} height={380} yFmt={(v) => `${Math.round(v)}%`} yLabel="Breed beaten" refY={{ v: 50, label: "breed average" }} onOpen={open} colorOf={() => SERIES[0]} />
        </ChartCard>
        <ChartCard title="Bull leaderboard" subtitle="Sort by any EPD. Small number under each EPD = breed percentile rank (1 = top 1%)."
          actions={<><input className="rounded-md border px-2 py-1 text-sm" placeholder="Search bull or sire" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.keys(TRAIT).map((k) => <option key={k} value={k}>Sort: {k}</option>)}</select></>}
          csv={() => [["tattoo", "name", "reg_no", "born", "sire", ...TABLE_COLS.flatMap((k) => [k, `${k} %rank`])], ...list.map((b) => [b.tattoo ?? "", b.name ?? "", b.reg_no ?? "", b.birth_date ?? "", b.sire_label ?? "", ...TABLE_COLS.flatMap((k) => [String(val(b, `epd:${k}`) ?? ""), String(b.eval?.pct?.[k] ?? "")])])]}>
          <div className="max-h-[560px] overflow-auto"><T><thead className="sticky top-0"><tr><th>Bull</th><th>Born</th><th>Sire</th>{TABLE_COLS.map((k) => <th key={k} className={`cursor-pointer ${k === sort ? "text-stone-900" : ""}`} onClick={() => setSort(k)}>{k}</th>)}</tr></thead><tbody>
            {list.map((b) => <tr key={b.id} className="cursor-pointer hover:bg-stone-50" onClick={() => open(b.id)}>
              <td className="font-medium">{b.tattoo} <span className="text-xs font-normal text-stone-500">{b.name}</span></td><td className="text-xs">{b.birth_date}</td><td className="text-xs">{b.sire_label}</td>
              {TABLE_COLS.map((k) => { const r = b.eval?.pct?.[k]; return <td key={k} className={`tabular-nums ${k === sort ? "bg-stone-50 font-semibold" : ""}`}>{fmtM(`epd:${k}`, val(b, `epd:${k}`))}{r != null && <div className={`text-[10px] ${Number(r) <= 10 ? "font-bold text-blue-700" : Number(r) <= 25 ? "text-blue-700" : "text-stone-400"}`}>{r}%</div>}</td>; })}
            </tr>)}
          </tbody></T></div>
        </ChartCard>
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Sire groups in the offering" subtitle="Bulls per sire, with the group's average $B. Click to open the sire."><HBars items={sireItems} fmt={(v) => String(v)} max={25} onClick={open} /></ChartCard>
          <ChartCard title="Each year's offering vs the last" subtitle={`Median ${trendK} of the bulls in each February sale group`}
            actions={<select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={trendK} onChange={(e) => setTrendK(e.target.value)}>{Object.keys(TRAIT).map((k) => <option key={k} value={k}>{k}</option>)}</select>}>
            <LineChart height={260} xFmt={(v) => `Feb ${v}`} yFmt={(v) => fmtM(`epd:${trendK}`, v)} series={[{ key: "m", label: `Median ${trendK}`, color: SERIES[0], points: yoy }]} refs={ref[trendK] != null ? [{ y: ref[trendK], label: "breed avg non-parent bull" }] : []} />
          </ChartCard>
        </div>
      </>}
    </div>
  );
}

/* ============ 15. EPD movers (weekly snapshots) ============ */
export function MoversBoard({ herd, open }: BoardProps) {
  const { bulls, controls } = useSaleGroup(herd);
  const [snaps, setSnaps] = useState<{ animal_id: string; as_of: string; data: Eval }[] | null>(null);
  const [k, setK] = useState("$B");
  const ids = bulls.map((b) => b.id).join(",");
  useEffect(() => { setSnaps(null); if (bulls.length) loadSnapshots(bulls.map((b) => b.id)).then(setSnaps); else setSnaps([]); }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const dates = [...new Set((snaps ?? []).map((s) => s.as_of))].sort();
  const byAnimal = new Map<string, { as_of: string; v: number | null }[]>();
  (snaps ?? []).forEach((s) => { const v = s.data?.epd?.[k]; (byAnimal.get(s.animal_id) ?? byAnimal.set(s.animal_id, []).get(s.animal_id)!).push({ as_of: s.as_of, v: v == null ? null : Number(v) }); });
  const prev = dates[dates.length - 2], last = dates[dates.length - 1], first = dates[0];
  const change = (id: string, from?: string) => { const h = byAnimal.get(id) ?? []; const a = h.find((x) => x.as_of === from)?.v, b = h.find((x) => x.as_of === last)?.v; return a != null && b != null ? b - a : null; };
  const [span, setSpan] = useState<"week" | "all">("week");
  const from = span === "week" ? prev : first;
  const movers = bulls.map((b) => ({ b, d: change(b.id, from) })).filter((m): m is { b: HA; d: number } => m.d != null && m.d !== 0).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const dirK = TRAIT[k]?.dir ?? 1;
  const top = movers.slice(0, 8);
  const color = useSlots(top.map((m) => m.b.id));
  const dateNum = (d: string) => new Date(d + "T12:00:00").getTime();
  const [rel, setRel] = useState(true);
  const base = (id: string) => (byAnimal.get(id) ?? []).find((p) => p.v != null)?.v ?? 0;
  const series: LineSeries[] = top.map((m) => ({ key: m.b.id, label: m.b.tattoo ?? label(m.b), color: color(m.b.id), points: (byAnimal.get(m.b.id) ?? []).map((p) => ({ x: dateNum(p.as_of), y: p.v == null ? null : rel ? p.v - base(m.b.id) : p.v })) }));
  const groupMean: LineSeries = { key: "avg", label: "Group average", color: "#191919", dashed: true, points: dates.map((d) => ({ x: dateNum(d), y: mean(bulls.map((b) => { const v = byAnimal.get(b.id)?.find((p) => p.as_of === d)?.v; return v == null ? null : rel ? v - base(b.id) : v; }).filter((v): v is number => v != null)) })) };
  return (
    <div className="space-y-4">
      {controls}
      <div className="flex flex-wrap items-center gap-2">
        <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={k} onChange={(e) => setK(e.target.value)}>{Object.keys(TRAIT).map((t) => <option key={t} value={t}>{t} — {traitLabel(t)}</option>)}</select>
        <Seg value={span} onChange={setSpan} options={[{ key: "week", label: "Since last weekly refresh" }, { key: "all", label: "Since first snapshot" }]} />
        <span className="text-sm text-stone-500">{dates.length} weekly snapshot{dates.length === 1 ? "" : "s"}{dates.length ? ` · ${first} → ${last}` : ""}</span>
      </div>
      {snaps == null ? <div className="card">Loading snapshots…</div> : dates.length < 2 ? (
        <Empty>Only one AAA snapshot so far ({first ?? "none"}). The weekly refresh saves a new one every Saturday; EPD movement shows up here after the next run.</Empty>
      ) : <>
        <div className="grid gap-3 sm:grid-cols-4">
          <Stat label="Bulls whose EPD moved" value={movers.length} sub={`of ${bulls.length}`} />
          <Stat label="Moved the right way" value={movers.filter((m) => m.d * (dirK || 1) > 0).length} tone="up" />
          <Stat label="Moved the wrong way" value={movers.filter((m) => m.d * (dirK || 1) < 0).length} tone="down" />
          <Stat label="Group average change" value={fmtM(`epd:${k}`, mean(movers.map((m) => m.d)))} />
        </div>
        <ChartCard title={`Biggest ${k} movers`} subtitle={`${from} → ${last}`}>
          <HBars items={movers.slice(0, 30).map((m) => ({ key: m.b.id, label: `${m.b.tattoo ?? ""} ${m.b.name ?? ""}`, value: m.d, color: m.d * (dirK || 1) >= 0 ? SERIES[0] : SERIES[7] }))} fmt={(v) => `${v > 0 ? "+" : ""}${v.toFixed(TRAIT[k]?.decimals ?? 2)}`} onClick={open} />
        </ChartCard>
        <ChartCard title={`${k} over time for the top movers`} subtitle={rel ? "Change since each bull's first snapshot, with the whole group's average change dashed." : "EPD at each weekly AAA run, with the group average dashed."}
          actions={<Seg value={rel ? "rel" : "abs"} onChange={(v) => setRel(v === "rel")} options={[{ key: "rel", label: "Change" }, { key: "abs", label: "Actual EPD" }]} />}>
          <LineChart height={320} series={[...series, groupMean]} yZero={rel} xFmt={(v) => new Date(v).toLocaleDateString(undefined, { month: "short", day: "numeric" })} yFmt={(v) => (rel ? `${v > 0 ? "+" : ""}${v.toFixed(TRAIT[k]?.decimals ?? 2)}` : fmtM(`epd:${k}`, v))} />
        </ChartCard>
      </>}
    </div>
  );
}

/* ============ 16. Buyer showcase ============ */
export function ShowcaseBoard({ herd, refs, open }: BoardProps) {
  const { sale, bulls, controls } = useSaleGroup(herd);
  const reg = herd.filter((a) => a.association === "AAA" && a.year);
  const years = [...new Set(reg.map((a) => a.year!))].sort();
  const firstY = years.find((y) => reg.filter((a) => a.year === y && a.eval?.pct?.$B != null).length >= 10) ?? years[0];
  const lastY = years[years.length - 1];
  const crop = (y: number) => reg.filter((a) => a.year === y);
  const beat = (rows: HA[], k: string) => mean(rows.map((a) => val(a, `pct:${k}`)).filter((v): v is number => v != null));
  const idx = ["$M", "$W", "$B", "$C"];
  const lines: LineSeries[] = idx.map((k, i) => ({ key: k, label: k, color: SERIES[i], points: years.filter((y) => y >= firstY).map((y) => { const c = crop(y).filter((a) => a.eval?.pct?.[k] != null); return { x: y, y: c.length >= 5 ? beat(c, k) : null, n: c.length }; }), fmt: (v) => `${Math.round(v)}%` }));
  const recent = reg.filter((a) => a.year! >= lastY - 2);
  const ref = refs.non_parent_bulls ?? {};
  const vsBreed = ["CED", "BW", "WW", "YW", "Milk", "Marb", "RE", "$M", "$W", "$B", "$C"].map((k) => { const m = mean(recent.map((a) => val(a, `epd:${k}`)).filter((v): v is number => v != null)); return { k, m, ref: ref[k], beat: beat(recent, k) }; }).filter((r) => Number.isFinite(r.beat));
  const elite = bulls.filter((b) => (b.eval?.pct?.$B ?? 101) <= 25).length;
  const first$B = beat(crop(firstY), "$B"), last$B = beat(crop(lastY), "$B");
  const cats = ["CED", "BW", "WW", "YW", "Milk", "Marb", "RE", "$M", "$W", "$B", "$C"].map((k) => ({ key: k, label: k, pts: bulls.map((b) => ({ id: b.id, v: val(b, `pct:${k}`)!, label: `${b.tattoo ?? ""} ${b.name ?? ""}` })).filter((p) => p.v != null) }));
  return (
    <div className="space-y-4">
      {controls}
      <div className="no-print flex justify-end"><button type="button" className="btn-ghost" onClick={() => window.print()}>Print / save as PDF</button></div>
      <section className="rounded-2xl border border-stone-200 bg-white p-6">
        <div className="text-xs font-semibold uppercase tracking-widest text-stone-500">High Point Genetics · Osceola, Iowa</div>
        <h2 className="mt-1 text-3xl font-bold tracking-tight">{years.length} years of measured, registered Angus genetics</h2>
        <p className="mt-2 max-w-3xl text-stone-600">Every calf weighed, every record sent to the American Angus Association. Here is what that work has produced, straight from AAA&apos;s own evaluation.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Registered calves recorded" value={reg.length.toLocaleString()} sub={`${years[0]}–${lastY}`} />
          <Stat label={`$B breed standing, ${firstY} → ${lastY}`} value={`${Math.round(first$B)}% → ${Math.round(last$B)}%`} sub="share of the Angus breed beaten, on average" tone={last$B > first$B ? "up" : undefined} />
          <Stat label={`Feb ${sale} bulls in breed top 25% $B`} value={`${elite} of ${bulls.length}`} />
          <Stat label="Genomic-enhanced EPDs" value={`${Math.round((bulls.filter((b) => b.genomic).length / Math.max(1, bulls.length)) * 100)}%`} sub={`of the Feb ${sale} offering`} />
        </div>
      </section>
      <ChartCard title="Climbing against the whole breed" subtitle="Average breed standing of each calf crop on the four $Value indexes: the share of all Angus cattle HPG calves beat. 50% = breed average.">
        <LineChart series={lines} height={340} yFmt={(v) => `${Math.round(v)}%`} refs={[{ y: 50, label: "Angus breed average" }]} />
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={`Last three calf crops (${lastY - 2}–${lastY}) vs the breed`} subtitle="Average share of the breed beaten. Right of center = better than breed average.">
          <HBars items={vsBreed.map((r) => ({ key: r.k, label: r.k, sub: `avg ${fmtM(`epd:${r.k}`, r.m)}${r.ref != null ? ` vs breed ${fmtM(`epd:${r.k}`, r.ref)}` : ""}`, value: r.beat - 50, color: r.beat >= 50 ? SERIES[0] : SERIES[7] }))} fmt={(v) => `${Math.round(v + 50)}%`} />
        </ChartCard>
        <ChartCard title={`The February ${sale} bulls`} subtitle="Each dot is a bull, placed by the share of the breed he beats.">
          {bulls.length ? <Strip cats={cats} height={320} yFmt={(v) => `${Math.round(v)}%`} refY={{ v: 50, label: "breed avg" }} onOpen={open} colorOf={() => SERIES[0]} /> : <Empty>Sale group not set.</Empty>}
        </ChartCard>
      </div>
      <p className="text-xs text-stone-500">Source: American Angus Association EPDs and percentile ranks, refreshed weekly. Breed averages are AAA&apos;s current non-parent bull averages.</p>
    </div>
  );
}

