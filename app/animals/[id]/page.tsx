"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { breedRef, type AnimalRow } from "@/lib/animals";
import { TRAITS, epd, fmt, type Eval } from "@/lib/traits";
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
  const [notes, setNotes] = useState("");
  const [descs, setDescs] = useState<{ sale_year: number; kind: string; body: string }[]>([]);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data } = await sb.from("v_animal_latest").select("*").eq("id", id).single();
      setA(data); setNotes(data?.notes ?? "");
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

  if (!a) return <div className="p-6">Loading…</div>;
  const n = (nid: string | null | undefined) => (nid ? tree[nid] : undefined);
  const Cell = ({ nid, label }: { nid: string | null | undefined; label: string }) => {
    const x = n(nid);
    return <div className="rounded-lg border bg-white p-2 text-sm"><div className="text-xs text-stone-400">{label}</div>{x ? <Link className="font-semibold underline" href={`/animals/${x.id}`}>{x.name ?? x.reg_no}</Link> : <span className="text-stone-400">unknown</span>}</div>;
  };
  const s = n(a.sire_id), d = n(a.dam_id);
  const traits = TRAITS.filter((t) => epd(a.eval, t.key) != null);
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 md:py-8">
      <div>
        <div className="text-sm text-stone-500">{[a.breed, a.sex, a.association, a.reg_no && `Reg ${a.reg_no}`, a.tattoo && `Tattoo ${a.tattoo}`, a.birth_date && `Born ${a.birth_date}`].filter(Boolean).join(" · ")}</div>
        <h1 className="text-3xl font-bold">{a.name ?? a.reg_no}</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card md:col-span-2">
          <div className="flex items-baseline justify-between"><h2 className="h2">EPDs vs. breed average</h2><span className="text-xs text-stone-500">{a.eval_as_of ? `as of ${a.eval_as_of}` : "no EPDs loaded"}</span></div>
          <table className="grid-t mt-2">
            <tbody>{traits.map((t) => {
              const v = epd(a.eval, t.key)!, r = ref[t.key]; const pct = a.eval?.pct?.[t.key];
              const score = t.dir === 0 || r == null ? 0 : (t.dir * (v - r)) / (Math.abs(r) || 1);
              return <tr key={t.key} className="border-b"><td className="w-16 py-1 font-semibold">{t.key}</td><td className="w-20 text-right font-mono">{fmt(t.key, v)}</td>
                <td className="w-20 text-right text-xs text-stone-500">{r != null ? `avg ${fmt(t.key, r)}` : ""}</td>
                <td className="w-16 text-right text-xs">{pct != null ? `top ${pct}%` : ""}</td><td className="w-full px-2"><div className="w-40 md:w-auto"><Diverging value={score} max={1} /></div></td></tr>;
            })}</tbody>
          </table>
          {!traits.length && <p className="text-stone-500">Load this animal&apos;s AAA export to see EPDs.</p>}
        </div>
        <div className="card space-y-2">
          <h2 className="h2">Sale record</h2>
          {sales.length === 0 ? <p className="text-stone-500">Not sold, or the sale isn&apos;t linked yet.</p> : sales.map((x, i) => (
            <div key={i} className="text-sm"><b>{money(x.price)}</b> · {x.year} {x.channel === "private_treaty" ? "private treaty" : `lot ${x.lot_code ?? x.lot_number}`}{x.interest_label ? ` · ${x.interest_label} sold` : ""}<br />
              {(x.buyers ?? []).map((b, j) => b.person_id && <Link key={j} className="underline" href={`/people/${b.person_id}`}>{buyerNames[b.person_id] ?? "buyer"}</Link>)}</div>))}
          {descs.length > 0 && <>
            <h2 className="h2 pt-2">Sale book description{descs.length > 1 ? "s" : ""}</h2>
            {descs.map((d, i) => <div key={i} className="border-l-2 border-stone-200 pl-3 text-sm"><div className="text-xs font-semibold text-stone-500">{d.sale_year} {d.kind === "final" ? "(written in the app)" : "sale book"}</div><p className="whitespace-pre-wrap">{d.body}</p></div>)}
          </>}
          {a.sex === "bull" && <Link className="text-sm underline" href="/descriptions">Write or draft descriptions →</Link>}
          <h2 className="h2 pt-2">Brian&apos;s notes</h2>
          <textarea className="input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => supabase().from("animals").update({ notes }).eq("id", id)} />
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
