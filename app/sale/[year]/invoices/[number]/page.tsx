"use client";
import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { useSaleEvent } from "@/lib/hooks";
import { purchasesFor, type InvLine } from "@/lib/invoice";
import { invoiceTotals, priceLines } from "@/lib/pricing";
import { money, num } from "@/lib/format";
import Receipt from "@/components/Receipt";

type Credit = { id: string; amount: number; reason: string | null; related_lot: string | null; status: string; applied_invoice_id: string | null };

export default function InvoicePage({ params }: { params: Promise<{ year: string; number: string }> }) {
  const p = use(params);
  const year = Number(p.year), number = Number(p.number);
  const { ev } = useSaleEvent(year);
  const [bidder, setBidder] = useState<{ id: string; number: number; name_on_record: string | null; person_id: string | null; ranch_id: string | null } | null>(null);
  const [person, setPerson] = useState<{ phone?: string; ranch?: string }>({});
  const [lines, setLines] = useState<InvLine[]>([]);
  const [credits, setCredits] = useState<Credit[]>([]);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [f, setF] = useState({ takeHome: 0, other: "", otherNote: "", paid: "", checks: "", notes: "", papers: false, billTo: "", applied: [] as string[] });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ev) return;
    (async () => {
      const sb = supabase();
      const { data: b } = await sb.from("bidders").select("id,number,name_on_record,person_id,ranch_id").eq("sale_event_id", ev.id).eq("number", number).maybeSingle();
      if (!b) { setMsg(`No buyer #${number} for ${year}.`); return; }
      setBidder(b);
      setLines(await purchasesFor(ev.id, b));
      if (b.person_id) {
        const { data: cps } = await sb.from("contact_points").select("kind,value,is_primary").eq("person_id", b.person_id).eq("kind", "phone").order("is_primary", { ascending: false }).limit(1);
        const { data: pr } = await sb.from("person_ranch").select("ranches(name)").eq("person_id", b.person_id).limit(1);
        setPerson({ phone: cps?.[0]?.value, ranch: (pr?.[0] as { ranches?: { name: string } } | undefined)?.ranches?.name });
        const { data: cr } = await sb.from("credits").select("*").eq("person_id", b.person_id).in("status", ["open", "applied"]);
        setCredits(cr ?? []);
      }
      const { data: inv } = await sb.from("invoices").select("*").eq("bidder_id", b.id).maybeSingle();
      if (inv) {
        setInvoiceId(inv.id);
        const linked = (await sb.from("credits").select("id").eq("applied_invoice_id", inv.id)).data ?? [];
        const carried = Number(inv.other_discount) + (inv.take_home_bulls ? 0 : Number(inv.take_home_credit)) + (linked.length ? 0 : Number(inv.credit_applied));
        setF({ takeHome: inv.take_home_bulls ?? 0, other: carried ? String(carried) : "",
          otherNote: inv.other_discount_note ?? (carried && !Number(inv.other_discount) ? "take-home / credit from the old sheet" : ""),
          paid: inv.amount_paid ? String(inv.amount_paid) : "", checks: inv.check_numbers ?? "", notes: inv.notes ?? "", papers: inv.papers_given, billTo: inv.bill_to_name ?? "",
          applied: linked.map((c: { id: string }) => c.id) });
      } else setF((x) => ({ ...x, billTo: b.name_on_record ?? "" }));
    })();
  }, [ev, number, year]);

  const perBull = ev?.settings?.take_home_credit_per_bull ?? 100;
  const priced = useMemo(() => priceLines(lines.map((l) => l.price), ev?.settings).map((x, i) => ({ ...x, lot: lines[i].lot_number + (lines[i].share < 100 ? ` (${lines[i].share}% share)` : "") })), [lines, ev]);
  const creditApplied = credits.filter((c) => f.applied.includes(c.id)).reduce((a, c) => a + Number(c.amount), 0);
  const t = invoiceTotals({ lines: priced, takeHomeBulls: f.takeHome, perBull, otherDiscount: num(f.other), creditApplied });
  const paid = num(f.paid);

  async function save(andPrint = false) {
    if (!ev || !bidder) return;
    setBusy(true); setMsg(null);
    try {
      const sb = supabase();
      const row = {
        sale_event_id: ev.id, bidder_id: bidder.id, person_id: bidder.person_id, ranch_id: bidder.ranch_id, bill_to_name: f.billTo || bidder.name_on_record,
        issued_on: ev.sale_date ?? new Date().toISOString().slice(0, 10), take_home_bulls: f.takeHome, take_home_credit: t.takeHome,
        other_discount: num(f.other), other_discount_note: f.otherNote || null, credit_applied: creditApplied,
        subtotal: t.subtotal, volume_discount: t.volume, total: t.total, amount_paid: paid, check_numbers: f.checks || null,
        status: paid >= t.total - 0.5 ? "paid" : "open", papers_given: f.papers, notes: f.notes || null,
        ...(andPrint ? { printed_at: new Date().toISOString() } : {}),
      };
      let id = invoiceId;
      if (id) { const { error } = await sb.from("invoices").update(row).eq("id", id); if (error) throw error; }
      else { const { data, error } = await sb.from("invoices").insert(row).select("id").single(); if (error) throw error; id = data.id; setInvoiceId(id); }
      for (let i = 0; i < lines.length; i++) {
        await sb.from("sales").update({ invoice_id: id, purchase_seq: i + 1, volume_discount_pct: priced[i].pct, volume_discount: priced[i].discount }).eq("id", lines[i].sale_id);
      }
      for (const c of credits) {
        const on = f.applied.includes(c.id);
        if (on && c.applied_invoice_id !== id) await sb.from("credits").update({ status: "applied", applied_invoice_id: id, applied_on: new Date().toISOString().slice(0, 10) }).eq("id", c.id);
        if (!on && c.applied_invoice_id === id) await sb.from("credits").update({ status: "open", applied_invoice_id: null, applied_on: null }).eq("id", c.id);
      }
      setMsg("Saved.");
      if (andPrint) setTimeout(() => window.print(), 100);
    } catch (e: unknown) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  if (!ev) return <div className="p-6">Loading…</div>;
  const dateStr = ev.sale_date ? new Date(ev.sale_date + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : String(year);
  return (
    <div className="mx-auto w-full max-w-[1800px] grid gap-4 xl:grid-cols-[420px_1fr] [&>*]:min-w-0 px-4 md:px-5 py-6 md:py-8">
      <div className="no-print space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="h1">Buyer #{number}</h1>
          <Link className="btn-ghost" href={`/sale/${year}/invoices`}>All invoices</Link>
        </div>
        {msg && <div className="rounded-lg bg-stone-100 p-3 text-sm">{msg}</div>}
        <div className="card space-y-3">
          <div><label className="label">Bill to</label><input className="input" value={f.billTo} onChange={(e) => setF({ ...f, billTo: e.target.value })} /></div>
          <div className="text-sm text-stone-600">{lines.length} {lines.length === 1 ? "lot" : "lots"} · volume discount {money(t.volume)} (3rd bull 3%, 4th 4% … up to 10%)</div>
          <div>
            <label className="label">Bulls going home today or tomorrow ({money(perBull)} each)</label>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-ghost px-4 text-xl" onClick={() => setF({ ...f, takeHome: Math.max(0, f.takeHome - 1) })}>−</button>
              <div className="w-12 text-center text-2xl font-bold">{f.takeHome}</div>
              <button className="btn-ghost px-4 text-xl" onClick={() => setF({ ...f, takeHome: Math.min(lines.length, f.takeHome + 1) })}>+</button>
              <button className="btn-ghost" onClick={() => setF({ ...f, takeHome: lines.length })}>All {lines.length}</button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="label">Other discount</label><input className="input" inputMode="decimal" value={f.other} onChange={(e) => setF({ ...f, other: e.target.value })} /></div>
            <div className="col-span-2"><label className="label">Reason</label><input className="input" placeholder="e.g. trucking" value={f.otherNote} onChange={(e) => setF({ ...f, otherNote: e.target.value })} /></div>
          </div>
          {credits.length > 0 && (
            <div>
              <label className="label">Credits on file</label>
              {credits.map((c) => {
                const usedElsewhere = c.status === "applied" && c.applied_invoice_id && c.applied_invoice_id !== invoiceId;
                return (
                  <label key={c.id} className={`flex items-center gap-2 rounded-lg border p-2 text-sm ${usedElsewhere ? "opacity-50" : ""}`}>
                    <input type="checkbox" disabled={!!usedElsewhere} checked={f.applied.includes(c.id)}
                      onChange={(e) => setF({ ...f, applied: e.target.checked ? [...f.applied, c.id] : f.applied.filter((x) => x !== c.id) })} />
                    <b>{money(c.amount)}</b> {c.reason ?? ""} {c.related_lot ? `(lot ${c.related_lot})` : ""} {usedElsewhere ? "· already used" : ""}
                  </label>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Amount paid</label><input className="input" inputMode="decimal" value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })} /></div>
            <div><label className="label">Check #</label><input className="input" value={f.checks} onChange={(e) => setF({ ...f, checks: e.target.value })} /></div>
          </div>
          <button className="btn-ghost w-full" onClick={() => setF({ ...f, paid: String(t.total) })}>Paid in full ({money(t.total, true)})</button>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.papers} onChange={(e) => setF({ ...f, papers: e.target.checked })} /> Registration papers / folders handed over</label>
          <div><label className="label">Notes</label><textarea className="input" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <div className="flex gap-2">
            <button className="btn flex-1 py-3" disabled={busy} onClick={() => save(true)}>Save & print</button>
            <button className="btn-ghost" disabled={busy} onClick={() => save(false)}>Save</button>
          </div>
          <p className="text-xs text-stone-500">Print two copies: one for the buyer, one to staple to their check. The invoice stays saved here, so you can reprint it any time.</p>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-stone-100 p-2 sm:p-4 print:overflow-visible print:border-0 print:bg-white print:p-0">
        <p className="no-print mb-2 px-1 text-xs text-stone-500 sm:hidden">Printed invoice preview. Swipe sideways to see all of it.</p>
        <Receipt r={{ date: dateStr, name: f.billTo || bidder?.name_on_record || "", ranch: person.ranch, buyerNumber: number, phone: person.phone,
          lines: priced, subtotal: t.subtotal, takeHome: t.takeHome, takeHomeLabel: `Take-home credit (${f.takeHome} × ${money(perBull)})`,
          other: num(f.other), otherNote: f.otherNote, credit: creditApplied, total: t.total, paid, checks: f.checks }} />
      </div>
    </div>
  );
}
