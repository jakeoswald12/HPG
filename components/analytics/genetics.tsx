"use client";
// Herd report card, sire lines, price drivers and the mating planner (moved here from the old Genetics tab).
// These run on the full AAA + sale data set, so each board loads it from the app-wide cache and brings its own controls.
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { geneticsData, peek } from "@/lib/preload";
import { SortTh, useSortable } from "@/components/Sortable";
import type { AnimalRow } from "@/lib/animals";
import { KEY_TRAITS, TRAIT, TRAITS, epd, fmt, type Eval } from "@/lib/traits";
import { calfEpds, goalScore, inbreeding, mean, priceDrivers, reportCard, type Ped } from "@/lib/genetics";
import { Diverging } from "@/components/Bars";
import { money } from "@/lib/format";

type SaleRow = { sale_id: string; year: number; channel: string; price: number; lot_number: string | null; animal_id: string; name: string | null; reg_no: string | null;
  sire_id: string | null; sire_name: string | null; association: string | null; eval: Eval | null; buyers: { person_id: string | null; share: number }[] | null };
type G = { animals: AnimalRow[]; sales: SaleRow[]; refBulls: Record<string, number>; refDams: Record<string, number> };

function useGenetics() {
  const [g, setG] = useState<G | undefined>(() => peek<G>("genetics"));
  useEffect(() => { geneticsData<AnimalRow, SaleRow, unknown>().then((d) => setG(d as unknown as G)); }, []);
  return g;
}
function Gate({ children }: { children: (g: G, withEpds: AnimalRow[]) => ReactNode }) {
  const g = useGenetics();
  if (!g) return <div className="card text-stone-500">Loading the herd…</div>;
  const withEpds = g.animals.filter((a) => a.eval?.epd && Object.keys(a.eval.epd).length);
  if (!withEpds.length) return <div className="card space-y-2"><p>Load the herd&apos;s AAA EPDs to turn this on.</p><Link className="btn" href="/herd/import">Load AAA / catalog data</Link></div>;
  return <>{children(g, withEpds)}</>;
}

export const ReportCardBoard = () => <Gate>{(g, w) => <ReportCard animals={w} refBulls={g.refBulls} refDams={g.refDams} />}</Gate>;
export const SireLinesBoard = () => <Gate>{(g) => <Sires animals={g.animals} sales={g.sales} />}</Gate>;
export const PriceBoard = () => <Gate>{(g) => <Price sales={g.sales} />}</Gate>;
export const MatingBoard = () => <Gate>{(g) => <Mating animals={g.animals} refDams={g.refDams} />}</Gate>;

function ReportCard({ animals, refBulls, refDams }: { animals: AnimalRow[]; refBulls: Record<string, number>; refDams: Record<string, number> }) {
  const years = [...new Set(animals.map((a) => a.birth_date?.slice(0, 4)).filter(Boolean))].sort().reverse() as string[];
  const [group, setGroup] = useState<"bull" | "female">("bull");
  const [year, setYear] = useState<string>("all");
  const cohort = animals.filter((a) => a.status !== "reference" && a.association !== "ASA" && (a.sex ?? "bull") === group && (year === "all" || a.birth_date?.startsWith(year)));
  const rows = reportCard(cohort.map((a) => a.eval!), group === "bull" ? refBulls : refDams).sort((a, b) => b.score - a.score);
  const scored = rows.filter((r) => r.trait.dir !== 0);
  type RC = (typeof rows)[number];
  const rc = useSortable<RC>(rows, { trait: (r) => r.trait.key, herd: (r) => r.herd, ref: (r) => r.ref, beat: (r) => (r.trait.dir === 0 ? null : r.pctBetter), score: (r) => (r.trait.dir === 0 ? null : r.score) });
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-40" value={group} onChange={(e) => setGroup(e.target.value as never)}><option value="bull">Bulls</option><option value="female">Cow herd</option></select>
        <select className="input w-40" value={year} onChange={(e) => setYear(e.target.value)}><option value="all">All birth years</option>{years.map((y) => <option key={y}>{y}</option>)}</select>
        <span className="text-sm text-stone-500">{cohort.length} Angus animals vs. AAA {group === "bull" ? "non-parent bull" : "current dam"} averages (2026)</span>
      </div>
      {scored.length > 0 && <p className="text-sm"><b>Strongest:</b> {scored.slice(0, 3).map((r) => r.trait.label).join(", ")}. <b>Weakest:</b> {scored.slice(-3).reverse().map((r) => r.trait.label).join(", ")}.</p>}
      <table className="grid-t">
        <thead><tr><SortTh k="trait" sort={rc.sort} onSort={rc.toggle}>Trait</SortTh><SortTh k="herd" sort={rc.sort} onSort={rc.toggle} right>Herd avg</SortTh><SortTh k="ref" sort={rc.sort} onSort={rc.toggle} right>Breed avg</SortTh><SortTh k="beat" sort={rc.sort} onSort={rc.toggle} right>Beat breed avg</SortTh><SortTh k="score" sort={rc.sort} onSort={rc.toggle} className="w-1/3 px-2">Worse ← → Better</SortTh></tr></thead>
        <tbody>{rc.sorted.map((r) => (
          <tr key={r.trait.key} className="border-b"><td className="py-1"><b>{r.trait.key}</b> <span className="text-stone-500">{r.trait.label}</span></td>
            <td className="text-right font-mono">{fmt(r.trait.key, r.herd)}</td><td className="text-right font-mono text-stone-500">{fmt(r.trait.key, r.ref)}</td>
            <td className="text-right">{r.trait.dir === 0 ? "—" : `${Math.round(r.pctBetter * 100)}%`}</td>
            <td className="w-full px-2"><div className="w-40 md:w-auto">{r.trait.dir === 0 ? <span className="text-xs text-stone-400">depends on your program</span> : <Diverging value={r.score} max={1.5} />}</div></td></tr>))}</tbody>
      </table>
    </div>
  );
}

function Sires({ animals, sales }: { animals: AnimalRow[]; sales: SaleRow[] }) {
  const byId = new Map(animals.map((a) => [a.id, a]));
  const groups = new Map<string, { sire: string; kids: AnimalRow[]; sold: SaleRow[] }>();
  animals.filter((a) => a.status !== "reference" && a.sire_id).forEach((a) => {
    const g = groups.get(a.sire_id!) ?? { sire: a.sire_id!, kids: [], sold: [] }; g.kids.push(a); groups.set(a.sire_id!, g);
  });
  sales.forEach((s) => { if (s.sire_id) { const g = groups.get(s.sire_id) ?? { sire: s.sire_id, kids: [], sold: [] }; g.sold.push(s); groups.set(s.sire_id, g); } });
  const rows = [...groups.values()].map((g) => ({ ...g, name: byId.get(g.sire)?.name ?? g.sold[0]?.sire_name ?? "?", avg: g.sold.length ? mean(g.sold.map((s) => s.price)) : null,
    top: g.sold.length ? Math.max(...g.sold.map((s) => s.price)) : null, eB: mean(g.kids.map((k) => epd(k.eval, "$B")).filter((v): v is number => v != null)),
    eM: mean(g.kids.map((k) => epd(k.eval, "$M")).filter((v): v is number => v != null)) }));
  type R = (typeof rows)[number];
  const { sorted, sort, toggle } = useSortable<R>(rows, {
    name: (r) => r.name, kids: (r) => r.kids.length, sold: (r) => r.sold.length, avg: (r) => r.avg, top: (r) => r.top,
    eB: (r) => (Number.isFinite(r.eB) ? r.eB : null), eM: (r) => (Number.isFinite(r.eM) ? r.eM : null),
  }, { key: "avg", dir: "desc" });
  return (
    <div className="card overflow-x-auto">
      <p className="mb-2 text-sm text-stone-500">Every sire with sons or daughters in the herd. Tap a column to sort by it.</p>
      <table className="grid-t"><thead><tr><SortTh k="name" sort={sort} onSort={toggle}>Sire</SortTh><SortTh k="kids" sort={sort} onSort={toggle} right>Progeny</SortTh><SortTh k="sold" sort={sort} onSort={toggle} right>Sold</SortTh>
        <SortTh k="avg" sort={sort} onSort={toggle} right>Avg price</SortTh><SortTh k="top" sort={sort} onSort={toggle} right>Top price</SortTh><SortTh k="eB" sort={sort} onSort={toggle} right>Progeny avg $B</SortTh><SortTh k="eM" sort={sort} onSort={toggle} right>Progeny avg $M</SortTh></tr></thead>
        <tbody>{sorted.map((r) => <tr key={r.sire}><td><Link className="underline" href={`/animals/${r.sire}`}>{r.name}</Link></td><td className="text-right">{r.kids.length}</td><td className="text-right">{r.sold.length}</td>
          <td className="text-right">{r.avg ? money(r.avg) : "—"}</td><td className="text-right">{r.top ? money(r.top) : "—"}</td><td className="text-right">{fmt("$B", Number.isFinite(r.eB) ? r.eB : null)}</td><td className="text-right">{fmt("$M", Number.isFinite(r.eM) ? r.eM : null)}</td></tr>)}</tbody></table>
    </div>
  );
}

function Price({ sales }: { sales: SaleRow[] }) {
  const [picked, setPicked] = useState<string[]>(["CED", "BW", "WW", "YW", "Marb", "RE", "$M", "$B"]);
  const auction = sales.filter((s) => s.channel === "auction" && s.association !== "ASA");
  const pd = useMemo(() => priceDrivers(auction, picked), [auction, picked]);
  type E = NonNullable<typeof pd>["effects"][number];
  const pe = useSortable<E>(pd?.effects ?? [], { trait: (e) => e.trait, perSd: (e) => e.perSd, perUnit: (e) => e.perUnit });
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <div className="text-sm">Traits to test: {TRAITS.filter((t) => t.dir !== 0).map((t) => (
          <label key={t.key} className="mr-3 inline-flex items-center gap-1"><input type="checkbox" checked={picked.includes(t.key)} onChange={(e) => setPicked(e.target.checked ? [...picked, t.key] : picked.filter((x) => x !== t.key))} />{t.key}</label>))}</div>
        {!pd ? <p className="text-stone-500">Need at least {picked.length + 5} sold Angus bulls with EPDs linked to their lots. Load each sale year&apos;s catalog data to unlock this.</p> : (<>
          <p className="text-sm">Based on <b>{pd.n}</b> bulls sold at auction. The model explains <b>{Math.round(pd.r2 * 100)}%</b> of the swing in price{pd.r2 < 0.3 ? " (the rest is looks, phenotype, lot order and the room on the day)" : ""}. Prices are compared within each sale year, so a strong year doesn&apos;t skew it.</p>
          <table className="grid-t"><thead><tr><SortTh k="trait" sort={pe.sort} onSort={pe.toggle}>Trait</SortTh><SortTh k="perSd" sort={pe.sort} onSort={pe.toggle} right>One breed-typical step more</SortTh><SortTh k="perUnit" sort={pe.sort} onSort={pe.toggle} right>Per 1 unit of EPD</SortTh><th>Reading</th></tr></thead>
            <tbody>{pe.sorted.map((e) => <tr key={e.trait}><td><b>{e.trait}</b> {TRAIT[e.trait].label}</td><td className="text-right">{e.perSd >= 0 ? "+" : ""}{money(e.perSd)}</td><td className="text-right">{e.perUnit >= 0 ? "+" : ""}{money(e.perUnit)}</td>
              <td className="text-xs text-stone-500">{Math.abs(e.perSd) < 150 ? "little effect" : e.perSd > 0 ? "buyers pay up for more" : "buyers pay less for more"}</td></tr>)}</tbody></table>
          <p className="text-xs text-stone-500">Traits move together (WW and YW, $B and Marb), so read these as a group. Use it as a guide alongside your own eye.</p>
        </>)}
      </div>
    </div>
  );
}

function Mating({ animals, refDams }: { animals: AnimalRow[]; refDams: Record<string, number> }) {
  const dams = animals.filter((a) => a.sex === "female" && a.status !== "reference" && a.eval?.epd);
  const sireIds = new Set(animals.map((a) => a.sire_id).filter(Boolean));
  const sires = animals.filter((a) => a.sex === "bull" && a.eval?.epd && (sireIds.has(a.id) || a.owner === "outside"));
  const [damId, setDamId] = useState(dams[0]?.id ?? "");
  const [goals, setGoals] = useState<Record<string, number>>({ CED: 1, BW: -1, WW: 1, Marb: 1, $M: 1, $B: 1, Doc: 0 });
  const ped: Ped = useMemo(() => new Map(animals.map((a) => [a.id, { sire: a.sire_id, dam: a.dam_id }])), [animals]);
  const dam = dams.find((d) => d.id === damId);
  const ranked = dam ? sires.map((s) => { const calf = calfEpds(s.eval, dam.eval); return { s, calf, F: inbreeding(s.id, dam.id, ped), score: goalScore(calf, goals, refDams) }; })
    .sort((a, b) => b.score - a.score) : [];
  type MP = (typeof ranked)[number];
  const top25 = ranked.slice(0, 25);
  const mp = useSortable<MP>(top25, { name: (r) => r.s.name ?? r.s.reg_no, F: (r) => r.F, score: (r) => r.score, ...Object.fromEntries(KEY_TRAITS.slice(0, 8).map((k) => [k, (r: MP) => r.calf[k] ?? null])) });
  if (!dams.length) return <div className="card text-stone-500">Load the cow herd&apos;s AAA export (females with EPDs) to plan matings.</div>;
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="card space-y-3">
        <CowSearch dams={dams} value={dam} onPick={setDamId} />
        <div className="label">What matters for this mating</div>
        {Object.keys(goals).map((k) => (
          <div key={k} className="flex items-center gap-2 text-sm"><span className="w-12 font-semibold">{k}</span>
            <input type="range" min={-2} max={2} step={1} value={goals[k]} onChange={(e) => setGoals({ ...goals, [k]: Number(e.target.value) })} className="flex-1" />
            <span className="w-24 text-xs text-stone-500">{goals[k] > 0 ? "want more" : goals[k] < 0 ? "want less" : "ignore"}</span></div>))}
      </div>
      <div className="card overflow-x-auto">
        <h2 className="h2 mb-2">Best sires for {dam?.name ?? "this cow"}</h2>
        <table className="grid-t"><thead><tr><SortTh k="name" sort={mp.sort} onSort={mp.toggle}>Sire</SortTh><SortTh k="score" sort={mp.sort} onSort={mp.toggle} right>Fit</SortTh><SortTh k="F" sort={mp.sort} onSort={mp.toggle} right>Inbreeding</SortTh>{KEY_TRAITS.slice(0, 8).map((k) => <SortTh key={k} k={k} sort={mp.sort} onSort={mp.toggle} right>{k}</SortTh>)}</tr></thead>
          <tbody>{mp.sorted.map(({ s, calf, F, score }) => <tr key={s.id} className={F >= 0.0625 ? "bg-red-50" : ""}><td><Link className="underline" href={`/animals/${s.id}`}>{s.name ?? s.reg_no}</Link></td><td className="text-right font-semibold tabular-nums">{score.toFixed(1)}</td>
            <td className={`text-right ${F >= 0.0625 ? "font-bold text-red-700" : ""}`}>{(F * 100).toFixed(1)}%</td>
            {KEY_TRAITS.slice(0, 8).map((k) => <td key={k} className="text-right font-mono text-xs">{fmt(k, calf[k] ?? null)}</td>)}</tr>)}</tbody></table>
        <p className="mt-2 text-xs text-stone-500">Calf EPDs are the average of sire and dam. Rows in red are 6.25% inbred or more (a half-sib mating is 12.5%). The inbreeding figure only sees ancestors that are loaded.</p>
      </div>
    </div>
  );
}

/** Type-ahead cow finder: matches name, tattoo or registration number. The herd is too big for a dropdown. */
function CowSearch({ dams, value, onPick }: { dams: AnimalRow[]; value: AnimalRow | undefined; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const label = (d: AnimalRow) => `${d.name ?? d.reg_no ?? "Unnamed"}${d.tattoo ? ` (${d.tattoo})` : ""}`;
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const words = t.split(/\s+/);
    return dams.filter((d) => { const hay = `${d.name ?? ""} ${d.tattoo ?? ""} ${d.reg_no ?? ""}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
      .sort((a, b) => Number((b.tattoo ?? "").toLowerCase() === t) - Number((a.tattoo ?? "").toLowerCase() === t)).slice(0, 12);
  }, [q, dams]);
  const pick = (d: AnimalRow) => { onPick(d.id); setQ(""); setOpen(false); setHi(0); };
  return (
    <div className="relative">
      <label className="label" htmlFor="cow-search">Cow</label>
      {value && <div className="mb-2 rounded-lg bg-stone-100 px-3 py-2 text-sm"><b>{label(value)}</b>{value.birth_date && <span className="text-stone-500"> · born {value.birth_date.slice(0, 4)}</span>}</div>}
      <input id="cow-search" className="input" placeholder={`Search ${dams.length.toLocaleString()} cows by name, tattoo or reg #`} value={q} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, hits.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && hits[hi]) { e.preventDefault(); pick(hits[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }} />
      {open && q.trim() && (
        <div className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-lg border border-stone-200 bg-white shadow-lg">
          {hits.length === 0 ? <div className="px-3 py-2 text-sm text-stone-500">No cow matches &ldquo;{q}&rdquo;.</div> : hits.map((d, i) => (
            <button key={d.id} type="button" onMouseDown={(e) => { e.preventDefault(); pick(d); }} onMouseEnter={() => setHi(i)}
              className={`block w-full px-3 py-2 text-left text-sm ${i === hi ? "bg-stone-100" : ""}`}>
              {label(d)}<span className="text-xs text-stone-500">{d.birth_date ? ` · ${d.birth_date.slice(0, 4)}` : ""}{d.reg_no && d.name ? ` · ${d.reg_no}` : ""}</span></button>))}
        </div>)}
    </div>
  );
}
