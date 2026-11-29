"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import PersonForm, { draftFrom, savePerson, type PersonDraft } from "@/components/PersonForm";
import type { PersonHit } from "@/components/PersonPicker";
import { useSortable, SortTh } from "@/components/Sortable";

type Purchase = { share_pct: number; sales: { id: string; price: number; channel: string; description: string | null; sold_on: string | null; rights: string; interest_label: string | null; lots: { lot_number: string; lot_code: string | null; breed: string | null; consignor: string; animals: { id: string; name: string | null; tattoo: string | null } | null } | null; sale_events: { year: number; kind: string } | null } };

export default function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [p, setP] = useState<(PersonHit & { source: string | null }) | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [invoices, setInvoices] = useState<{ id: string; total: number; amount_due: number; status: string; sale_events: { year: number }; bidders: { number: number } | null }[]>([]);
  const [credits, setCredits] = useState<{ id: string; amount: number; reason: string | null; status: string }[]>([]);
  const [acts, setActs] = useState<{ id: string; kind: string; details: string | null; occurred_at: string }[]>([]);
  const [rels, setRels] = useState<{ id: string; first_name: string; last_name: string }[]>([]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PersonDraft | null>(null);
  const [note, setNote] = useState("");
  const [web, setWeb] = useState<{ visits: number; last: string; recent: { at: string; kind: string; title: string | null; path: string | null }[] } | null>(null);

  async function load() {
    const sb = supabase();
    const { data } = await sb.from("people").select("id,first_name,last_name,notes,source,addresses(line1,city,state,zip,is_primary),contact_points(kind,value,label,is_primary),person_ranch(ranches(id,name))").eq("id", id).single();
    setP(data); if (data) setDraft(draftFrom(data));
    const { data: pu } = await sb.from("sale_buyers").select("share_pct,sales(id,price,channel,description,sold_on,rights,interest_label,lots(lot_number,lot_code,breed,consignor,animals(id,name,tattoo)),sale_events(year,kind))").eq("person_id", id);
    setPurchases(((pu ?? []) as unknown as Purchase[]).filter((x) => x.sales).sort((a, b) => (b.sales.sale_events?.year ?? 0) - (a.sales.sale_events?.year ?? 0)));
    const { data: inv } = await sb.from("invoices").select("id,total,amount_due,status,sale_events(year),bidders(number)").eq("person_id", id).order("issued_on", { ascending: false });
    setInvoices((inv ?? []) as never);
    setCredits((await sb.from("credits").select("id,amount,reason,status").eq("person_id", id)).data ?? []);
    setActs((await sb.from("activities").select("id,kind,details,occurred_at").eq("person_id", id).order("occurred_at", { ascending: false })).data ?? []);
    const { data: r } = await sb.from("person_relationships").select("person_a,person_b").or(`person_a.eq.${id},person_b.eq.${id}`);
    const otherIds = (r ?? []).map((x: { person_a: string; person_b: string }) => (x.person_a === id ? x.person_b : x.person_a));
    setRels(otherIds.length ? (await sb.from("people").select("id,first_name,last_name").in("id", otherIds)).data ?? [] : []);
    const { data: vs } = await sb.from("site_visitors").select("id,visits,last_seen").eq("person_id", id);
    if (vs?.length) {
      const ids = vs.map((v: { id: string }) => v.id);
      const { data: ev } = await sb.from("site_events").select("at,kind,title,path").in("visitor_id", ids).order("at", { ascending: false }).limit(5);
      setWeb({ visits: vs.reduce((a: number, v: { visits: number }) => a + v.visits, 0), last: vs.map((v: { last_seen: string }) => v.last_seen).sort().reverse()[0], recent: ev ?? [] });
    } else setWeb(null);
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ps = useSortable(purchases, {
    year: (x) => x.sales.sale_events?.year, lot: (x) => x.sales.lots?.lot_code ?? x.sales.lots?.lot_number ?? x.sales.description,
    breed: (x) => x.sales.lots?.breed, how: (x) => x.sales.channel, price: (x) => Number(x.sales.price) * Number(x.share_pct) / 100,
  });
  if (!p) return <div className="p-6">Loading…</div>;
  const total = purchases.reduce((a, x) => a + Number(x.sales.price) * Number(x.share_pct) / 100, 0);
  const years = [...new Set(purchases.map((x) => x.sales.sale_events?.year))];
  const status = purchases.length ? "Customer" : "Prospect";
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold uppercase tracking-wide text-stone-500">{status}{years.length ? ` · bought in ${years.join(", ")}` : ""}</div>
          <h1 className="text-3xl font-bold">{p.first_name} {p.last_name}</h1>
          {p.person_ranch.map((r) => r.ranches && <div key={r.ranches.id} className="text-lg">{r.ranches.name}</div>)}
          {rels.length > 0 && <div className="text-sm text-stone-600">Household: {rels.map((r, i) => <span key={r.id}>{i ? ", " : ""}<Link className="underline" href={`/people/${r.id}`}>{r.first_name} {r.last_name}</Link></span>)}</div>}
        </div>
        <button className="btn-ghost" onClick={() => setEditing(!editing)}>{editing ? "Close" : "Edit"}</button>
      </div>
      {editing && draft && (
        <div className="card space-y-3">
          <PersonForm draft={draft} onChange={setDraft} />
          <button className="btn" onClick={async () => { await savePerson(draft); setEditing(false); load(); }}>Save</button>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card space-y-2">
          <h2 className="h2">Contact</h2>
          {p.contact_points.map((c, i) => (
            <div key={i}>{c.kind === "phone" ? <a className="underline" href={`tel:${c.value}`}>{c.value}</a> : <a className="underline" href={`mailto:${c.value}`}>{c.value}</a>}{c.label ? <span className="text-stone-500"> ({c.label})</span> : null}</div>
          ))}
          {p.addresses.map((a, i) => <div key={i} className={a.is_primary ? "" : "text-stone-400"}>{a.line1}<br />{a.city}, {a.state} {a.zip}</div>)}
          {p.notes && <p className="rounded bg-amber-50 p-2 text-sm">{p.notes}</p>}
          {p.source && <p className="text-xs text-stone-400">From: {p.source}</p>}
          {web && (
            <div className="mt-3 space-y-1.5 border-t border-stone-100 pt-3">
              <div className="label">On the website</div>
              <div className="text-sm"><b>{web.visits}</b> visit{web.visits === 1 ? "" : "s"} · last {new Date(web.last).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</div>
              <ul className="space-y-0.5 text-xs text-stone-500">{web.recent.map((e, i) => <li key={i}>{e.kind === "catalog" ? (e.title ?? "Requested a sale book") : (e.title?.replace(/\s*[|–-]\s*High Point.*$/i, "") || e.path)}</li>)}</ul>
            </div>
          )}
        </div>
        <div className="card md:col-span-2">
          <div className="flex items-baseline justify-between"><h2 className="h2">Purchases</h2><div className="text-sm">{purchases.length} head · {money(total)}</div></div>
          {purchases.length === 0 ? <p className="text-stone-500">No purchases on record.</p> : (
            <table className="grid-t mt-2">
              <thead><tr><SortTh k="year" sort={ps.sort} onSort={ps.toggle}>Year</SortTh><SortTh k="lot" sort={ps.sort} onSort={ps.toggle}>Lot</SortTh><SortTh k="breed" sort={ps.sort} onSort={ps.toggle}>Breed</SortTh><SortTh k="how" sort={ps.sort} onSort={ps.toggle}>How</SortTh><SortTh k="price" sort={ps.sort} onSort={ps.toggle} right>Price</SortTh></tr></thead>
              <tbody>{ps.sorted.map((x) => (
                <tr key={x.sales.id}><td>{x.sales.sale_events?.year}</td><td><span className="font-mono">{x.sales.lots?.lot_code ?? x.sales.lots?.lot_number ?? x.sales.description}</span>{x.sales.lots?.animals && <div className="text-xs"><a className="underline" href={`/animals/${x.sales.lots.animals.id}`}>{x.sales.lots.animals.name}</a></div>}</td><td>{x.sales.lots?.breed}</td>
                  <td>{x.sales.channel === "private_treaty" ? "Private treaty" : "Auction"}{x.sales.interest_label ? ` · ${x.sales.interest_label}` : ""}{Number(x.share_pct) < 100 ? ` · split ${x.share_pct}% with co-buyer` : ""}</td>
                  <td className="text-right">{money(Number(x.sales.price) * Number(x.share_pct) / 100)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
        <div className="card">
          <h2 className="h2 mb-2">Invoices</h2>
          {invoices.map((i) => (
            <div key={i.id} className="flex justify-between border-b py-1 text-sm">
              <Link className="underline" href={i.bidders ? `/sale/${i.sale_events.year}/invoices/${i.bidders.number}` : `/private-treaty?invoice=${i.id}`}>{i.sale_events.year}{i.bidders ? ` · #${i.bidders.number}` : ""}</Link>
              <span>{money(i.total)} {Number(i.amount_due) > 0.5 ? <b className="text-amber-700">· {money(i.amount_due)} due</b> : "· paid"}</span>
            </div>
          ))}
          {credits.length > 0 && <h3 className="mt-3 font-semibold">Credits</h3>}
          {credits.map((c) => <div key={c.id} className="text-sm">{money(c.amount)} · {c.status} {c.reason ? `· ${c.reason}` : ""}</div>)}
        </div>
        <div className="card md:col-span-2">
          <h2 className="h2 mb-2">History & notes</h2>
          <div className="mb-3 flex gap-2">
            <input className="input" placeholder="Add a note (call, visit, what they're looking for…)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn" onClick={async () => { if (!note.trim()) return; await supabase().from("activities").insert({ person_id: id, kind: "note", details: note.trim() }); setNote(""); load(); }}>Add</button>
          </div>
          <ul className="space-y-1 text-sm">{acts.map((a) => <li key={a.id}><span className="text-stone-400">{a.occurred_at.slice(0, 10)}</span> · <b>{a.kind.replace("_", " ")}</b> {a.details}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}
