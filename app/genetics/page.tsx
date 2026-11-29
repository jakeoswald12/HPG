"use client";
import Link from "next/link";
import { LineChart } from "@/components/viz/LineChart";
import { SortTh, useSortable } from "@/components/Sortable";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { breedRef, loadAll, type AnimalRow } from "@/lib/animals";
import { KEY_TRAITS, TRAIT, TRAITS, epd, fmt, type Eval } from "@/lib/traits";
import { calfEpds, cosine, goalScore, inbreeding, mean, priceDrivers, profile, reportCard, traitStats, type Ped } from "@/lib/genetics";
import { Diverging } from "@/components/Bars";
import { money } from "@/lib/format";

type SaleRow = { sale_id: string; year: number; channel: string; price: number; lot_number: string | null; animal_id: string; name: string | null; reg_no: string | null;
  sire_id: string | null; sire_name: string | null; association: string | null; eval: Eval | null; buyers: { person_id: string | null; share: number }[] | null };
type Cust = { person_id: string; first_name: string; last_name: string; last_year: number | null; head: number; phone: string | null; city: string | null; state: string | null };

const TABS = [["card", "Herd report card"], ["trend", "Trends"], ["sires", "Sire lines"], ["price", "What drives price"], ["mate", "Mating planner"], ["buyers", "Buyer matching"]] as const;

export default function Genetics() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("card");
  const [animals, setAnimals] = useState<AnimalRow[] | null>(null);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [refBulls, setRefBulls] = useState<Record<string, number>>({});
  const [refDams, setRefDams] = useState<Record<string, number>>({});
  const [cust, setCust] = useState<Cust[]>([]);
  useEffect(() => {
    (async () => {
      const [a, s, rb, rd, c] = await Promise.all([loadAll<AnimalRow>("v_animal_latest"), loadAll<SaleRow>("v_animal_sales"), breedRef("non_parent_bulls"), breedRef("current_dams"),
        loadAll<Cust>("v_customer_summary", "person_id,first_name,last_name,last_year,head,phone,city,state")]);
      setAnimals(a); setSales(s); setRefBulls(rb); setRefDams(rd); setCust(c);
    })();
  }, []);
  if (!animals) return <div className="p-6">Loading the herd…</div>;
  const withEpds = animals.filter((a) => a.eval?.epd && Object.keys(a.eval.epd).length);
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1 page-title">Genetics</h1>
        <div className="text-sm text-stone-500">{withEpds.length} animals with EPDs · {sales.filter((s) => s.eval).length} sold bulls with EPDs</div>
      </div>
      {withEpds.length === 0 ? (
        <div className="card space-y-2"><h2 className="h2">Load the herd&apos;s EPDs to turn this on</h2>
          <p>Every view here runs on AAA data: herd strengths and weaknesses, genetic trend, which sire lines sell best, what buyers actually pay for, mating plans with inbreeding checks, and which lots to send each repeat buyer.</p>
          <Link className="btn" href="/herd/import">Load AAA / catalog data</Link></div>
      ) : (<>
        <div className="flex flex-wrap gap-1">{TABS.map(([k, l]) => <button key={k} className={tab === k ? "btn" : "btn-ghost"} onClick={() => setTab(k)}>{l}</button>)}</div>
        {tab === "card" && <ReportCard animals={withEpds} refBulls={refBulls} refDams={refDams} />}
        {tab === "trend" && <Trends animals={withEpds} refBulls={refBulls} />}
        {tab === "sires" && <Sires animals={animals} sales={sales} />}
        {tab === "price" && <Price sales={sales} animals={animals} />}
        {tab === "mate" && <Mating animals={animals} refDams={refDams} />}
        {tab === "buyers" && <Buyers sales={sales} animals={animals} cust={cust} />}
      </>)}
    </div>
  );
}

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

function Trends({ animals, refBulls }: { animals: AnimalRow[]; refBulls: Record<string, number> }) {
  const [trait, setTrait] = useState("$B");
  const own = animals.filter((a) => a.status !== "reference" && a.association !== "ASA");
  const byYear = new Map<string, number[]>();
  own.forEach((a) => { const y = a.birth_date?.slice(0, 4); const v = epd(a.eval, trait); if (y && v != null) byYear.set(y, [...(byYear.get(y) ?? []), v]); });
  const pts = [...byYear].sort().map(([y, v]) => ({ x: Number(y), y: mean(v), n: v.length }));
  const f = (v: number) => fmt(trait, v);
  const first = pts[0], last = pts[pts.length - 1];
  return (
    <div className="card space-y-3">
      <select className="input w-full sm:w-72" value={trait} onChange={(e) => setTrait(e.target.value)}>{TRAITS.map((t) => <option key={t.key} value={t.key}>{t.key} · {t.label}</option>)}</select>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-500">
        <span>Herd average by birth year</span>
        {refBulls[trait] != null && <span>Breed average {f(refBulls[trait])}</span>}
        <span>{TRAIT[trait].dir === -1 ? "Lower is better" : TRAIT[trait].dir === 1 ? "Higher is better" : "Depends on your program"}</span>
      </div>
      {first && last && (
        <div className="flex gap-6">
          <div><div className="text-xs font-semibold uppercase tracking-wider text-stone-500">{first.x}</div><div className="text-xl font-bold tabular-nums">{f(first.y)}</div></div>
          <div><div className="text-xs font-semibold uppercase tracking-wider text-stone-500">{last.x}</div><div className="text-xl font-bold tabular-nums">{f(last.y)}</div></div>
        </div>
      )}
      <LineChart height={240} yFmt={f} xFmt={(v) => String(Math.round(v))}
        refs={refBulls[trait] != null ? [{ y: refBulls[trait], label: "Breed avg" }] : []}
        series={[{ key: trait, label: `${trait} herd average`, color: "#9b1d2e", fmt: f, points: pts }]} />
      <p className="text-xs text-stone-400">Tap or hover the line to see each year&apos;s value.</p>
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

function Price({ sales, animals }: { sales: SaleRow[]; animals: AnimalRow[] }) {
  const [picked, setPicked] = useState<string[]>(["CED", "BW", "WW", "YW", "Marb", "RE", "$M", "$B"]);
  const auction = sales.filter((s) => s.channel === "auction" && s.association !== "ASA");
  const pd = useMemo(() => priceDrivers(auction, picked), [auction, picked]);
  const soldIds = new Set(sales.map((s) => s.animal_id));
  const unsold = animals.filter((a) => a.sex === "bull" && a.status !== "reference" && !soldIds.has(a.id) && a.eval?.epd);
  type E = NonNullable<typeof pd>["effects"][number];
  const pe = useSortable<E>(pd?.effects ?? [], { trait: (e) => e.trait, perSd: (e) => e.perSd, perUnit: (e) => e.perUnit });
  const guide = useMemo(() => (pd ? unsold.map((a) => ({ a, p: pd.predict(a.eval!) })) : []), [pd, unsold]);
  const gp = useSortable(guide, { bull: (r) => r.a.name ?? r.a.reg_no, sire: (r) => r.a.sire_label ?? r.a.sire_name, p: (r) => r.p }, { key: "p", dir: "desc" });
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
      {pd && unsold.length > 0 && (
        <div className="card"><h2 className="h2 mb-2">Guide prices for bulls not yet sold</h2>
          <table className="grid-t"><thead><tr><SortTh k="bull" sort={gp.sort} onSort={gp.toggle}>Bull</SortTh><SortTh k="sire" sort={gp.sort} onSort={gp.toggle}>Sire</SortTh><SortTh k="p" sort={gp.sort} onSort={gp.toggle} right>Guide price</SortTh></tr></thead>
            <tbody>{gp.sorted.map(({ a, p }) => <tr key={a.id}><td><Link className="underline" href={`/animals/${a.id}`}>{a.name ?? a.reg_no}</Link></td><td>{a.sire_label ?? a.sire_name}</td><td className="text-right">{money(Math.round(p / 250) * 250)}</td></tr>)}</tbody></table></div>
      )}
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
        <div><label className="label">Cow</label><select className="input" value={damId} onChange={(e) => setDamId(e.target.value)}>{dams.map((d) => <option key={d.id} value={d.id}>{d.name ?? d.reg_no} {d.tattoo ? `(${d.tattoo})` : ""}</option>)}</select></div>
        <div className="label">What matters for this mating</div>
        {Object.keys(goals).map((k) => (
          <div key={k} className="flex items-center gap-2 text-sm"><span className="w-12 font-semibold">{k}</span>
            <input type="range" min={-2} max={2} step={1} value={goals[k]} onChange={(e) => setGoals({ ...goals, [k]: Number(e.target.value) })} className="flex-1" />
            <span className="w-24 text-xs text-stone-500">{goals[k] > 0 ? "want more" : goals[k] < 0 ? "want less" : "ignore"}</span></div>))}
      </div>
      <div className="card overflow-x-auto">
        <h2 className="h2 mb-2">Best sires for {dam?.name ?? "this cow"}</h2>
        <table className="grid-t"><thead><tr><SortTh k="name" sort={mp.sort} onSort={mp.toggle}>Sire</SortTh><SortTh k="F" sort={mp.sort} onSort={mp.toggle} right>Inbreeding</SortTh>{KEY_TRAITS.slice(0, 8).map((k) => <SortTh key={k} k={k} sort={mp.sort} onSort={mp.toggle} right>{k}</SortTh>)}<SortTh k="score" sort={mp.sort} onSort={mp.toggle} right>Fit</SortTh></tr></thead>
          <tbody>{mp.sorted.map(({ s, calf, F, score }) => <tr key={s.id} className={F >= 0.0625 ? "bg-red-50" : ""}><td><Link className="underline" href={`/animals/${s.id}`}>{s.name ?? s.reg_no}</Link></td>
            <td className={`text-right ${F >= 0.0625 ? "font-bold text-red-700" : ""}`}>{(F * 100).toFixed(1)}%</td>
            {KEY_TRAITS.slice(0, 8).map((k) => <td key={k} className="text-right font-mono text-xs">{fmt(k, calf[k] ?? null)}</td>)}<td className="text-right">{score.toFixed(1)}</td></tr>)}</tbody></table>
        <p className="mt-2 text-xs text-stone-500">Calf EPDs are the average of sire and dam. Rows in red are 6.25% inbred or more (a half-sib mating is 12.5%). The inbreeding figure only sees ancestors that are loaded.</p>
      </div>
    </div>
  );
}

function Buyers({ sales, animals, cust }: { sales: SaleRow[]; animals: AnimalRow[]; cust: Cust[] }) {
  const years = [...new Set(sales.map((s) => s.year))].sort().reverse();
  const nextYear = new Date().getMonth() >= 3 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  const [catalogYear, setCatalogYear] = useState<number>(nextYear);
  const [lots, setLots] = useState<{ lot_number: string; animal: AnimalRow }[]>([]);
  const traits = ["CED", "BW", "WW", "YW", "Milk", "Marb", "RE", "$M", "$B"];
  useEffect(() => {
    (async () => {
      const { data: ev } = await supabase().from("sale_events").select("id").eq("year", catalogYear).eq("kind", "auction").maybeSingle();
      if (!ev) { setLots([]); return; }
      const { data } = await supabase().from("lots").select("lot_number,animal_id").eq("sale_event_id", ev.id).not("animal_id", "is", null);
      const byId = new Map(animals.map((a) => [a.id, a]));
      setLots((data ?? []).map((l: { lot_number: string; animal_id: string }) => ({ lot_number: l.lot_number, animal: byId.get(l.animal_id)! })).filter((l: { animal?: AnimalRow }) => l.animal?.eval));
    })();
  }, [catalogYear, animals]);
  const stats = traitStats([...sales.map((s) => s.eval).filter(Boolean), ...lots.map((l) => l.animal.eval)] as Eval[], traits);
  const byPerson = new Map<string, SaleRow[]>();
  sales.forEach((s) => (s.buyers ?? []).forEach((b) => { if (b.person_id && s.eval) byPerson.set(b.person_id, [...(byPerson.get(b.person_id) ?? []), s]); }));
  const names = new Map(cust.map((c) => [c.person_id, c]));
  const matches = [...byPerson].filter(([, ss]) => ss.length >= 2).map(([pid, ss]) => {
    const p = profile(ss.map((s) => s.eval!), traits, stats);
    const best = lots.map((l) => ({ l, sim: cosine(p, profile([l.animal.eval!], traits, stats)) })).sort((a, b) => b.sim - a.sim).slice(0, 4);
    const leaning = traits.map((t, i) => ({ t, v: p[i] })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 2).map((x) => `${x.v > 0 ? "high" : "low"} ${x.t}`);
    return { pid, c: names.get(pid), n: ss.length, leaning, best };
  }).sort((a, b) => b.n - a.n);
  const due = cust.filter((c) => c.head > 0 && c.last_year != null && nextYear - c.last_year >= 3 && nextYear - c.last_year <= 5).sort((a, b) => (a.last_year ?? 0) - (b.last_year ?? 0));
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 mr-auto">Which lots to send each repeat buyer</h2>
          <span className="text-sm">Catalog year</span><select className="input w-28" value={catalogYear} onChange={(e) => setCatalogYear(Number(e.target.value))}>{[nextYear, ...years].filter((v, i, a) => a.indexOf(v) === i).map((y) => <option key={y}>{y}</option>)}</select></div>
        {lots.length === 0 ? <p className="text-stone-500">No lots with EPDs for {catalogYear} yet. Set up that sale and load its catalog export with the lot numbers.</p> : (
          <table className="grid-t"><thead><tr><th>Buyer</th><th>Has bought</th><th>Leans toward</th><th>Best-fit lots this year</th></tr></thead>
            <tbody>{matches.map((m) => <tr key={m.pid}><td><Link className="underline" href={`/people/${m.pid}`}>{m.c ? `${m.c.first_name} ${m.c.last_name}` : "?"}</Link><div className="text-xs text-stone-500">{m.c?.phone}</div></td>
              <td>{m.n} bulls</td><td className="text-sm">{m.leaning.join(", ")}</td><td className="text-sm">{m.best.map((b) => `Lot ${b.l.lot_number}`).join(", ")}</td></tr>)}</tbody></table>)}
        <p className="text-xs text-stone-500">Matching compares the EPD profile of what each buyer has picked before with every lot in the catalog.</p>
      </div>
      <div className="card">
        <h2 className="h2 mb-2">Due for a replacement bull ({due.length})</h2>
        <p className="mb-2 text-sm text-stone-500">Customers whose last purchase was 3–5 sales ago. A good list for a call or a catalog before the {nextYear} sale.</p>
        <table className="grid-t"><thead><tr><th>Name</th><th>Where</th><th>Phone</th><th>Last bought</th><th>Head bought</th></tr></thead>
          <tbody>{due.map((c) => <tr key={c.person_id}><td><Link className="underline" href={`/people/${c.person_id}`}>{c.first_name} {c.last_name}</Link></td><td>{[c.city, c.state].filter(Boolean).join(", ")}</td><td>{c.phone}</td><td>{c.last_year}</td><td>{c.head}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}
