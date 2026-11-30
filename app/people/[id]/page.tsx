"use client";
import { NoteComposer, NoteList } from "@/components/Notes";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import { draftFrom, savePerson, type PersonDraft } from "@/components/PersonForm";
import { STATUSES, effectiveStatuses } from "@/lib/status";
import { refreshPeople } from "@/lib/people";
import { Mail, Phone } from "lucide-react";
import type { PersonHit } from "@/components/PersonPicker";
import { useSortable, SortTh } from "@/components/Sortable";

type Purchase = { share_pct: number; sales: { id: string; price: number; channel: string; description: string | null; sold_on: string | null; rights: string; interest_label: string | null; lots: { lot_number: string; lot_code: string | null; breed: string | null; consignor: string; animals: { id: string; name: string | null; tattoo: string | null } | null } | null; sale_events: { year: number; kind: string } | null } };

export default function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [p, setP] = useState<(PersonHit & { source: string | null; statuses: string[] | null; closed_reason: string | null }) | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [invoices, setInvoices] = useState<{ id: string; total: number; amount_due: number; status: string; sale_events: { year: number }; bidders: { number: number } | null }[]>([]);
  const [credits, setCredits] = useState<{ id: string; amount: number; reason: string | null; status: string }[]>([]);
  const [acts, setActs] = useState<{ id: string; kind: string; details: string | null; occurred_at: string; updated_at: string | null }[]>([]);
  const [rels, setRels] = useState<{ id: string; first_name: string; last_name: string }[]>([]);
  const [draft, setDraft] = useState<PersonDraft | null>(null);
  const [saved, setSaved] = useState<PersonDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [web, setWeb] = useState<{ visits: number; last: string; recent: { at: string; kind: string; title: string | null; path: string | null }[] } | null>(null);

  async function load() {
    const sb = supabase();
    const { data } = await sb.from("people").select("id,first_name,last_name,notes,source,statuses,closed_reason,addresses(line1,city,state,zip,is_primary),contact_points(kind,value,label,is_primary),person_ranch(ranches(id,name))").eq("id", id).single();
    setP(data); if (data) { const d = draftFrom(data); setDraft(d); setSaved(d); }
    const { data: pu } = await sb.from("sale_buyers").select("share_pct,sales(id,price,channel,description,sold_on,rights,interest_label,lots(lot_number,lot_code,breed,consignor,animals(id,name,tattoo)),sale_events(year,kind))").eq("person_id", id);
    setPurchases(((pu ?? []) as unknown as Purchase[]).filter((x) => x.sales).sort((a, b) => (b.sales.sale_events?.year ?? 0) - (a.sales.sale_events?.year ?? 0)));
    const { data: inv } = await sb.from("invoices").select("id,total,amount_due,status,sale_events(year),bidders(number)").eq("person_id", id).order("issued_on", { ascending: false });
    setInvoices((inv ?? []) as never);
    setCredits((await sb.from("credits").select("id,amount,reason,status").eq("person_id", id)).data ?? []);
    setActs((await sb.from("activities").select("id,kind,details,occurred_at,updated_at").eq("person_id", id).order("occurred_at", { ascending: false })).data ?? []);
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

  // Click any field to edit it; "Save changes" appears once something's different.
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const set = (k: keyof PersonDraft) => (v: string) => setDraft((d) => d && { ...d, [k]: v });
  async function save() {
    if (!draft) return;
    setSaving(true); setSaveErr(null);
    try { await savePerson({ ...draft, clearEmpty: true }); await load(); refreshPeople(); }
    catch (e: unknown) { setSaveErr(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(false); }
  }

  const ps = useSortable(purchases, {
    year: (x) => x.sales.sale_events?.year, lot: (x) => x.sales.lots?.lot_code ?? x.sales.lots?.lot_number ?? x.sales.description,
    breed: (x) => x.sales.lots?.breed, how: (x) => x.sales.channel, price: (x) => Number(x.sales.price) * Number(x.share_pct) / 100,
  });
  if (!p) return <div className="p-6">Loading…</div>;
  const total = purchases.reduce((a, x) => a + Number(x.sales.price) * Number(x.share_pct) / 100, 0);
  const years = [...new Set(purchases.map((x) => x.sales.sale_events?.year))];
  if (!draft) return null;
  const head = purchases.length;
  const shown = effectiveStatuses(draft.statuses, head);
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold uppercase tracking-wide text-stone-500">{years.length ? `Bought in ${years.join(", ")}` : "No purchases yet"}</div>
          <div className="flex flex-wrap">
            <Inline className="w-auto text-3xl font-bold [field-sizing:content]" size={Math.max(4, draft.first_name.length)} value={draft.first_name} onChange={set("first_name")} placeholder="First name" aria-label="First name" />
            <Inline className="w-auto text-3xl font-bold [field-sizing:content]" style={{ marginLeft: "0.3rem" }} size={Math.max(4, draft.last_name.length)} value={draft.last_name} onChange={set("last_name")} placeholder="Last name" aria-label="Last name" />
          </div>
          <Inline className="max-w-md text-lg" value={draft.ranch} onChange={set("ranch")} placeholder="Add ranch or company" aria-label="Ranch or company" />
          {rels.length > 0 && <div className="text-sm text-stone-600">Household: {rels.map((r, i) => <span key={r.id}>{i ? ", " : ""}<Link className="underline" href={`/people/${r.id}`}>{r.first_name} {r.last_name}</Link></span>)}</div>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select className={`input min-h-9 w-52 py-1.5 text-sm font-medium ${shown[0] ? "" : "text-stone-500"}`} aria-label="Status"
              value={shown[0] ?? ""} onChange={(e) => setDraft((d) => d && { ...d, statuses: e.target.value ? [e.target.value] : [] })}>
              <option value="">No status</option>
              {STATUSES.map((st) => <option key={st.key} value={st.key}>{st.label}</option>)}
            </select>
            {shown.includes("closed") && (
              <input className="input min-h-9 w-80 max-w-full py-1.5 text-sm" placeholder="Why closed? e.g. sold his herd" value={draft.closed_reason ?? ""} onChange={(e) => set("closed_reason")(e.target.value)} aria-label="Closed reason" />
            )}
          </div>
        </div>
        <div className={`flex items-center gap-2 transition-opacity ${dirty || saving ? "opacity-100" : "pointer-events-none opacity-0"}`} aria-hidden={!dirty && !saving}>
          {saveErr && <span className="text-sm text-red-700">{saveErr}</span>}
          <button className="btn-ghost" disabled={saving} onClick={() => setDraft(saved)}>Discard</button>
          <button className="btn" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card space-y-2">
          <h2 className="h2">Contact</h2>
          <Field label="Phone" action={draft.phone && <a className="text-stone-400 hover:text-stone-800" href={`tel:${draft.phone}`} aria-label="Call"><Phone className="h-4 w-4" /></a>}>
            <Inline value={draft.phone} onChange={set("phone")} placeholder="Add phone" inputMode="tel" />
          </Field>
          <Field label="Email" action={draft.email && <a className="text-stone-400 hover:text-stone-800" href={`mailto:${draft.email}`} aria-label="Email"><Mail className="h-4 w-4" /></a>}>
            <Inline value={draft.email} onChange={set("email")} placeholder="Add email" type="email" />
          </Field>
          <Field label="Street"><Inline value={draft.line1} onChange={set("line1")} placeholder="Add street address" /></Field>
          <div className="grid grid-cols-[1fr_4.5rem_6rem] gap-2">
            <Field label="City"><Inline value={draft.city} onChange={set("city")} placeholder="City" /></Field>
            <Field label="State"><Inline value={draft.state} onChange={(v) => set("state")(v.toUpperCase())} placeholder="ST" maxLength={2} /></Field>
            <Field label="Zip"><Inline value={draft.zip} onChange={set("zip")} placeholder="Zip" inputMode="numeric" /></Field>
          </div>
          <Field label="Notes"><InlineArea value={draft.notes} onChange={set("notes")} placeholder="Add notes" /></Field>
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
          {/* Notes can be typed or spoken, then edited or deleted. Other history (check-ins, sales…) is shown as-is. */}
          <div className="mb-3"><NoteComposer placeholder="Add a note (call, visit, what they're looking for…)" onSubmit={async (t) => {
            const { data: me } = await supabase().auth.getUser();
            const { error } = await supabase().from("activities").insert({ person_id: id, kind: "note", details: t, created_by: me.user?.email ?? null });
            if (error) throw error; await load();
          }} /></div>
          <NoteList empty="No history or notes yet."
            notes={acts.map((a) => ({ id: a.id, body: a.details ?? "", at: a.occurred_at, edited: a.updated_at, label: a.kind === "note" ? undefined : a.kind.replace(/_/g, " "), readOnly: a.kind !== "note" }))}
            onEdit={async (aid, body) => { await supabase().from("activities").update({ details: body, updated_at: new Date().toISOString() }).eq("id", aid); await load(); }}
            onDelete={async (aid) => { await supabase().from("activities").delete().eq("id", aid); await load(); }} />
        </div>
      </div>
    </div>
  );
}

/* Fields that read like plain text but are editable on click. */
function Inline({ value, onChange, className = "", ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & { value: string; onChange: (v: string) => void }) {
  const width = /(^|\s)w-/.test(className) ? "" : "w-[calc(100%+1rem)]"; // full width, plus the hover box's side padding
  return <input {...rest} value={value} onChange={(e) => onChange(e.target.value)} className={`inline-field ${width} ${className}`} />;
}
function InlineArea({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <textarea rows={Math.max(2, value.split("\n").length)} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="inline-field w-[calc(100%+1rem)] resize-none" />;
}
function Field({ label, action, children }: { label: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between"><span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">{label}</span>{action}</div>
      {children}
    </div>
  );
}
