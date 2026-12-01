"use client";
import AnimalNotes from "@/components/AnimalNotes";
import AnimalPasture from "@/components/pasture/AnimalPasture";
import { BullScorecard, CowBreedingCard } from "@/components/repro/ProfileCards";
import BullWeb from "@/components/web/BullWeb";
import { Segmented } from "@/components/DataTable";
import Link from "next/link";
import { use, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase/client";
import { breedRef, type AnimalRow } from "@/lib/animals";
import { TRAITS, epd, fmt, type Eval } from "@/lib/traits";
import { mean, sd } from "@/lib/genetics";
import { Diverging } from "@/components/Bars";
import { money } from "@/lib/format";

type Node = { id: string; name: string | null; reg_no: string | null; sire_id: string | null; dam_id: string | null };

export default function AnimalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [a, setA] = useState<AnimalRow | null>(null);
  const [tree, setTree] = useState<Record<string, Node>>({});
  const [kids, setKids] = useState<(AnimalRow & { price?: number })[]>([]);
  const [sales, setSales] = useState<{ year: number; lot_number: string | null; lot_code: string | null; interest_label: string | null; price: number; channel: string; buyers: { person_id: string | null }[] | null }[]>([]);
  const [buyerNames, setBuyerNames] = useState<Record<string, string>>({});
  const [hist, setHist] = useState<{ as_of: string; data: Eval }[]>([]);
  const [ref, setRef] = useState<Record<string, number>>({});
  const [descs, setDescs] = useState<{ sale_year: number; kind: string; body: string }[]>([]);
  const [vs, setVs] = useState<"breed" | "crop">("breed");
  // HPG bull crop: the bulls in the same sale catalog as this one, or else HPG bulls born the same year.
  const [crop, setCrop] = useState<{ label: string; evals: { id: string; eval: Eval | null }[] } | null>(null);
  const [saleLot, setSaleLot] = useState<{ year: number; lot_number: string } | null>(null);
  const [saleWt, setSaleWt] = useState<{ value: number; measured_on: string | null } | null>(null);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data } = await sb.from("v_animal_latest").select("*").eq("id", id).single();
      setA(data);
      loadCrop(data);
      sb.from("measurements").select("value,measured_on,kind").eq("animal_id", id).ilike("kind", "%weight%").order("measured_on", { ascending: false }).limit(1)
        .then(({ data: m }: { data: { value: number; measured_on: string | null }[] | null }) => setSaleWt(m?.[0] ?? null));
      const yr = new Date().getFullYear();
      sb.from("lots").select("lot_number,sale_events!inner(year,kind)").eq("animal_id", id).gte("sale_events.year", yr).eq("sale_events.kind", "auction").limit(1)
        .then(({ data: l }: { data: { lot_number: string; sale_events: { year: number } }[] | null }) => setSaleLot(l?.[0] ? { year: l[0].sale_events.year, lot_number: l[0].lot_number } : null));
      sb.from("bull_descriptions").select("sale_year,kind,body").eq("animal_id", id).in("kind", ["catalog", "final"]).order("sale_year", { ascending: false }).then(({ data: d }: { data: { sale_year: number; kind: string; body: string }[] | null }) => setDescs(d ?? []));
      setRef(await breedRef(data?.sex === "female" ? "current_dams" : "non_parent_bulls"));
      // pedigree up to 3 generations
      const t: Record<string, Node> = {};
      let frontier = [id];
      for (let g = 0; g < 3 && frontier.length; g++) {
        const { data: ns } = await sb.from("animals").select("id,name,reg_no,sire_id,dam_id").in("id", frontier);
        (ns ?? []).forEach((n: Node) => (t[n.id] = n));
        frontier = (ns ?? []).flatMap((n: Node) => [n.sire_id, n.dam_id]).filter((x: string | null): x is string => !!x && !t[x]);
      }
      if (frontier.length) { const { data: ns } = await sb.from("animals").select("id,name,reg_no,sire_id,dam_id").in("id", frontier); (ns ?? []).forEach((n: Node) => (t[n.id] = n)); }
      setTree(t);
      const { data: k } = await sb.from("v_animal_latest").select("*").or(`sire_id.eq.${id},dam_id.eq.${id}`).limit(300);
      const { data: ks } = await sb.from("v_animal_sales").select("animal_id,price").in("animal_id", (k ?? []).map((x: AnimalRow) => x.id));
      const px = new Map((ks ?? []).map((x: { animal_id: string; price: number }) => [x.animal_id, x.price]));
      setKids((k ?? []).map((x: AnimalRow) => ({ ...x, price: px.get(x.id) as number | undefined })));
      const { data: s } = await sb.from("v_animal_sales").select("year,lot_number,lot_code,interest_label,price,channel,buyers").eq("animal_id", id);
      setSales(s ?? []);
      const pids = (s ?? []).flatMap((x: { buyers: { person_id: string | null }[] | null }) => (x.buyers ?? []).map((b) => b.person_id)).filter(Boolean) as string[];
      if (pids.length) { const { data: ps } = await sb.from("people").select("id,first_name,last_name").in("id", pids); setBuyerNames(Object.fromEntries((ps ?? []).map((p: { id: string; first_name: string; last_name: string }) => [p.id, `${p.first_name} ${p.last_name}`]))); }
      const { data: h } = await sb.from("evaluations").select("as_of,data").eq("animal_id", id).order("as_of");
      setHist(h ?? []);
    })();
  }, [id]);

  async function loadCrop(x: AnimalRow | null) {
    if (!x) return;
    const sb = supabase();
    const { data: cl } = await sb.from("catalog_lots").select("sale_year").eq("animal_id", x.id).order("sale_year", { ascending: false }).limit(1);
    const year = cl?.[0]?.sale_year as number | undefined;
    if (year && x.sex === "bull") {
      const { data: ids } = await sb.from("catalog_lots").select("animal_id").eq("sale_year", year).neq("gender", "Cow").not("animal_id", "is", null);
      const { data: ev } = await sb.from("v_animal_latest").select("id,eval").in("id", (ids ?? []).map((r: { animal_id: string }) => r.animal_id));
      setCrop({ label: `${year} sale bulls`, evals: ev ?? [] }); return;
    }
    const by = x.birth_date?.slice(0, 4);
    if (!by) return;
    const { data: ev } = await sb.from("v_animal_latest").select("id,eval").eq("sex", x.sex ?? "bull").neq("owner", "outside").neq("status", "reference")
      .gte("birth_date", `${by}-01-01`).lte("birth_date", `${by}-12-31`).limit(2000);
    setCrop({ label: `HPG ${x.sex === "female" ? "heifers" : "bulls"} born ${by}`, evals: ev ?? [] });
  }
  // Crop averages, spread and this animal's rank in the crop, per trait.
  const cropStats = useMemo(() => {
    if (!crop) return {} as Record<string, { m: number; s: number; rank: number; n: number }>;
    return Object.fromEntries(TRAITS.map((t) => {
      const vals = crop.evals.map((c) => epd(c.eval, t.key)).filter((v): v is number => v != null);
      const me = epd(a?.eval, t.key);
      const rank = me == null || t.dir === 0 ? 0 : 1 + vals.filter((v) => (t.dir === -1 ? v < me : v > me)).length;
      return [t.key, { m: mean(vals), s: sd(vals), rank, n: vals.length }];
    }).filter(([, v]) => (v as { n: number }).n > 0));
  }, [crop, a]);

  if (!a) return <div className="p-6">Loading…</div>;
  const n = (nid: string | null | undefined) => (nid ? tree[nid] : undefined);
  const Cell = ({ nid, label }: { nid: string | null | undefined; label: string }) => {
    const x = n(nid);
    return <div className="rounded-lg border bg-white p-2 text-sm"><div className="text-xs text-stone-400">{label}</div>{x ? <Link className="font-semibold underline" href={`/animals/${x.id}`}>{x.name ?? x.reg_no}</Link> : <span className="text-stone-400">unknown</span>}</div>;
  };
  const s = n(a.sire_id), d = n(a.dam_id);
  const traits = TRAITS.filter((t) => epd(a.eval, t.key) != null);
  const perf = (k: string) => { const v = a.eval?.perf?.[k]; return v == null || v === "" ? null : Number(v); };
  const lb = (v: number | null) => (v == null ? null : `${Math.round(v).toLocaleString()} lb`);
  const age = a.birth_date ? Math.floor((Date.now() - new Date(a.birth_date).getTime()) / (30.44 * 86400000)) : null;
  const facts: [string, ReactNode][] = [
    ["Breed", a.breed], ["Sex", a.sex ? a.sex[0].toUpperCase() + a.sex.slice(1) : null],
    ["Registration #", a.reg_no ? `${a.association ? a.association + " " : ""}${a.reg_no}` : null], ["Tattoo", a.tattoo],
    ["Birth date", a.birth_date ? `${a.birth_date}${age != null ? ` (${age} mo)` : ""}` : null],
    ["Sire", s ? <Link className="underline" href={`/animals/${s.id}`}>{s.name ?? s.reg_no}</Link> : a.sire_label ?? a.sire_name],
    ["Dam", d ? <Link className="underline" href={`/animals/${d.id}`}>{d.name ?? d.reg_no}</Link> : a.dam_label ?? a.dam_name],
    ["Birth weight", lb(perf("Birth Wt"))], ["Weaning weight", perf("WN Adj WT") != null ? `${lb(perf("WN Adj WT"))} adj.` : null],
    ["Yearling weight", perf("YR Adj WT") != null ? `${lb(perf("YR Adj WT"))} adj.` : null],
    ["Scan weight", lb(perf("USND Actual Scan Wt"))],
    ["Sale weight", saleWt ? `${lb(saleWt.value)}${saleWt.measured_on ? ` · ${saleWt.measured_on}` : ""}` : null],
  ];
  const rows = traits.map((t) => {
    const v = epd(a.eval, t.key)!;
    if (vs === "breed") {
      const r = ref[t.key]; const pct = a.eval?.pct?.[t.key];
      return { t, v, avg: r, note: pct != null ? `top ${pct}%` : "", score: t.dir === 0 || r == null ? 0 : (t.dir * (v - r)) / (Math.abs(r) || 1), max: 1 };
    }
    const c = cropStats[t.key];
    return { t, v, avg: c?.m, note: c && c.rank ? `#${c.rank} of ${c.n}` : "", score: !c || t.dir === 0 || !Number.isFinite(c.s) || !c.s ? 0 : (t.dir * (v - c.m)) / c.s, max: 2 };
  });
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
      <h1 className="text-3xl font-bold">{a.name ?? a.reg_no}</h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
        <div className="space-y-4">
          <div className="card space-y-3">
            <div className="flex items-baseline justify-between gap-2"><h2 className="h2">Key data</h2>{saleLot && <span className="rounded-full bg-stone-900 px-2.5 py-0.5 text-xs font-semibold text-white">Lot {saleLot.lot_number} · {saleLot.year} sale</span>}</div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
              {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-stone-500">{k}</dt><dd className={v ? "" : "text-stone-400"}>{v || "—"}</dd></div>)}
            </dl>
            <div className="border-t pt-3">
              <h3 className="mb-1 font-semibold">Sale record</h3>
              {sales.length === 0 ? <p className="text-sm text-stone-500">Not sold, or the sale isn&apos;t linked yet.</p> : sales.map((x, i) => (
                <div key={i} className="text-sm"><b>{money(x.price)}</b> · {x.year} {x.channel === "private_treaty" ? "private treaty" : `lot ${x.lot_code ?? x.lot_number}`}{x.interest_label ? ` · ${x.interest_label} sold` : ""}<br />
                  {(x.buyers ?? []).map((b, j) => b.person_id && <Link key={j} className="underline" href={`/people/${b.person_id}`}>{buyerNames[b.person_id] ?? "buyer"}</Link>)}</div>))}
            </div>
            {descs.length > 0 && <div className="space-y-2 border-t pt-3">
              <h3 className="font-semibold">Sale book description{descs.length > 1 ? "s" : ""}</h3>
              {descs.map((x, i) => <div key={i} className="border-l-2 border-stone-200 pl-3 text-sm"><div className="text-xs font-semibold text-stone-500">{x.sale_year} {x.kind === "final" ? "(written in the app)" : "sale book"}</div><p className="whitespace-pre-wrap">{x.body}</p></div>)}
            </div>}
            {a.sex === "bull" && <Link className="text-sm underline" href="/descriptions">Write or draft descriptions →</Link>}
          </div>
          {a.status !== "reference" && <AnimalPasture animalId={id} sex={a.sex} />}
          {a.sex === "female" && a.status !== "reference" && <CowBreedingCard cowId={id} />}
          {a.sex === "bull" && <BullScorecard animalId={id} />}
          <div className="card space-y-2">
            <h2 className="h2">Brian&apos;s notes</h2>
            <AnimalNotes animalId={id} />
            {a.notes && <p className="text-xs text-stone-400">Record: {a.notes}</p>}
          </div>
          <BullWeb animalId={id} />
        </div>
        <div className="card self-start">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented size="sm" value={vs} onChange={setVs} options={[["breed", "vs. breed average"], ["crop", "vs. HPG bull crop"]] as const} />
            <span className="text-xs text-stone-500">{vs === "crop" ? (crop ? `${crop.label} (${crop.evals.length})` : "loading…") : a.eval_as_of ? `AAA ${a.sex === "female" ? "current dams" : "non-parent bulls"} · EPDs as of ${a.eval_as_of}` : "no EPDs loaded"}</span>
          </div>
          <table className="grid-t mt-2">
            <tbody>{rows.map(({ t, v, avg, note, score, max }) => (
              <tr key={t.key} className="border-b"><td className="w-16 py-1 font-semibold">{t.key}</td><td className="w-20 text-right font-mono">{fmt(t.key, v)}</td>
                <td className="w-24 text-right text-xs text-stone-500">{avg != null && Number.isFinite(avg) ? `avg ${fmt(t.key, avg)}` : ""}</td>
                <td className="w-20 text-right text-xs whitespace-nowrap">{note}</td><td className="w-full px-2"><div className="w-40 md:w-auto"><Diverging value={score} max={max} /></div></td></tr>))}</tbody>
          </table>
          {!traits.length && <p className="text-stone-500">Load this animal&apos;s AAA export to see EPDs.</p>}
          {vs === "crop" && traits.length > 0 && <p className="mt-2 text-xs text-stone-500">Bars are in standard deviations of the crop. Rank counts from the best end of each trait.</p>}
        </div>
      </div>
      <div className="card">
        <h2 className="h2 mb-3">Pedigree</h2>
        <div className="grid grid-cols-3 items-center gap-2">
          <Cell nid={a.id} label="This animal" />
          <div className="space-y-2"><Cell nid={a.sire_id} label="Sire" /><Cell nid={a.dam_id} label="Dam" /></div>
          <div className="space-y-2"><Cell nid={s?.sire_id} label="Sire's sire" /><Cell nid={s?.dam_id} label="Sire's dam" /><Cell nid={d?.sire_id} label="Dam's sire" /><Cell nid={d?.dam_id} label="Dam's dam" /></div>
        </div>
      </div>
      {kids.length > 0 && (
        <div className="card">
          <h2 className="h2 mb-2">Progeny ({kids.length}){kids.some((k) => k.price) && ` · ${kids.filter((k) => k.price).length} sold, avg ${money(kids.filter((k) => k.price).reduce((s, k) => s + (k.price ?? 0), 0) / kids.filter((k) => k.price).length)}`}</h2>
          <table className="grid-t"><thead><tr><th>Name</th><th>Born</th><th>Sex</th><th className="text-right">$B</th><th className="text-right">$M</th><th className="text-right">Sold for</th></tr></thead>
            <tbody>{kids.map((k) => <tr key={k.id}><td><Link className="underline" href={`/animals/${k.id}`}>{k.name ?? k.reg_no}</Link></td><td>{k.birth_date}</td><td>{k.sex}</td>
              <td className="text-right">{fmt("$B", epd(k.eval, "$B"))}</td><td className="text-right">{fmt("$M", epd(k.eval, "$M"))}</td><td className="text-right">{k.price ? money(k.price) : ""}</td></tr>)}</tbody></table>
        </div>
      )}
      {hist.length > 1 && (
        <div className="card">
          <h2 className="h2 mb-2">How the numbers moved</h2>
          <table className="grid-t"><thead><tr><th>As of</th>{["CED", "BW", "WW", "YW", "Marb", "$M", "$B", "$C"].map((k) => <th key={k} className="text-right">{k}</th>)}</tr></thead>
            <tbody>{hist.map((h) => <tr key={h.as_of}><td>{h.as_of}</td>{["CED", "BW", "WW", "YW", "Marb", "$M", "$B", "$C"].map((k) => <td key={k} className="text-right font-mono text-xs">{fmt(k, epd(h.data, k))}</td>)}</tr>)}</tbody></table>
        </div>
      )}
    </div>
  );
}
