"use client";
import { peek, saleEvents } from "@/lib/preload";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { SaleEvent } from "@/lib/hooks";
import { CalendarDays, Gavel, Handshake, Plus, Receipt, UserCheck } from "lucide-react";

export default function SaleIndex() {
  const [events, setEvents] = useState<SaleEvent[]>(() => peek<SaleEvent[]>("saleEvents") ?? []);
  const [busy, setBusy] = useState(false);
  const nextYear = new Date().getMonth() >= 3 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  // Cached app-wide; refetched after any change on this page.
  async function load(force = true) { setEvents(await saleEvents<SaleEvent>(force)); }
  useEffect(() => { load(false); }, []);
  async function create() {
    setBusy(true);
    const date = prompt(`Sale date for ${nextYear} (YYYY-MM-DD)?`, `${nextYear}-02-27`);
    await supabase().from("sale_events").insert({ year: nextYear, name: `${nextYear} High Point Genetics Bull Sale`, kind: "auction", sale_date: date || null, location: "Osceola, IA" });
    await supabase().from("sale_events").insert({ year: nextYear, name: `${nextYear} Private treaty`, kind: "private_treaty" });
    setBusy(false); load();
  }
  const has = events.some((e) => e.year === nextYear);
  // Upcoming = a sale still ahead of us (or within a week after, while invoices wrap up); everything else is "earlier".
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const isUpcoming = (e: SaleEvent) => e.sale_date ? e.sale_date >= weekAgo : e.year >= Number(today.slice(0, 4));
  const cur = events.find(isUpcoming);
  const past = events.filter((e) => e !== cur);
  const when = (e: SaleEvent) => e.sale_date ? new Date(e.sale_date + "T12:00:00").toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : e === cur ? "Date not set yet" : "Date not on file";
  const steps = (y: number) => [
    { href: `/sale/${y}/checkin`, n: 1, title: "Check-in", body: "Find or add the buyer, hand out a number", icon: UserCheck },
    { href: `/sale/${y}/clerk`, n: 2, title: "Clerk", body: "Enter buyer number and price as lots sell", icon: Gavel },
    { href: `/sale/${y}/invoices`, n: 3, title: "Invoices", body: "Totals, discounts, payments, receipts", icon: Receipt },
  ];
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-8 px-4 md:px-5 py-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1 page-title">Sale day</h1>
        <div className="flex flex-wrap gap-2 md:ml-auto">
          <Link className="btn-ghost" href="/private-treaty"><Handshake className="h-4 w-4" />Private treaty sale</Link>
          {!has && <button className="btn" onClick={create} disabled={busy}><Plus className="h-4 w-4" />Set up the {nextYear} sale</button>}
        </div>
      </div>
      {cur && (
        <section className="card space-y-5 p-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-brand-700">Upcoming sale</div>
            <div className="mt-1 text-2xl font-bold tracking-tight">{cur.name}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-stone-500"><CalendarDays className="h-4 w-4" />
              <input type="date" aria-label="Sale date" className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-stone-700" value={cur.sale_date ?? ""}
                onChange={async (e) => { await supabase().from("sale_events").update({ sale_date: e.target.value || null }).eq("id", cur.id); load(); }} />
              <span>· {cur.location ?? "Osceola, IA"}</span></div>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {steps(cur.year).map((st) => { const I = st.icon; return (
              <Link key={st.n} href={st.href} className="group flex items-start gap-3 rounded-2xl border border-stone-200 p-4 transition hover:border-stone-300 hover:bg-stone-50">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white"><I className="h-5 w-5" /></span>
                <span><span className="block text-[17px] font-semibold"><span className="text-stone-400">{st.n}.</span> {st.title}</span><span className="block text-sm leading-snug text-stone-500">{st.body}</span></span>
              </Link>); })}
          </div>
        </section>
      )}
      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="h2">Earlier sales</h2>
          <div className="table-wrap">
            <table className="grid-t">
              <tbody>
                {past.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3"><div className="font-semibold">{e.year}</div><div className="text-xs text-stone-500">{when(e)}</div></td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Link className="chip" href={`/sale/${e.year}/checkin`}>Check-in</Link>
                        <Link className="chip" href={`/sale/${e.year}/clerk`}>Clerk</Link>
                        <Link className="chip" href={`/sale/${e.year}/invoices`}>Invoices</Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
