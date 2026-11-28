"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useMe } from "@/lib/hooks";
import NotStaff from "@/components/NotStaff";
import { money } from "@/lib/format";
import { ChevronRight, CircleDollarSign, FileText, Gavel, HandCoins, History, MessageCircle, PenLine, Users, Wheat, type LucideIcon } from "lucide-react";

type Stat = { year: number; gross: number; sold: number; buyers: number };

export default function Home() {
  const me = useMe();
  const [stats, setStats] = useState<Stat[]>([]);
  const [counts, setCounts] = useState<{ people: number; openInvoices: number; openCredits: number } | null>(null);
  useEffect(() => {
    if (!me?.staff) return;
    (async () => {
      const sb = supabase();
      const { data: evs } = await sb.from("sale_events").select("id,year,kind").order("year", { ascending: false });
      const out: Stat[] = [];
      for (const e of (evs ?? []).filter((e: { kind: string }) => e.kind === "auction")) {
        const { data: s } = await sb.from("sales").select("price,bidder_id").eq("sale_event_id", e.id);
        const rows = s ?? [];
        out.push({ year: e.year, gross: rows.reduce((a: number, r: { price: number }) => a + Number(r.price), 0), sold: rows.length,
          buyers: new Set(rows.map((r: { bidder_id: string }) => r.bidder_id)).size });
      }
      setStats(out);
      const [{ count: people }, { count: openInvoices }, { count: openCredits }] = await Promise.all([
        sb.from("people").select("id", { count: "exact", head: true }).is("merged_into", null),
        sb.from("invoices").select("id", { count: "exact", head: true }).eq("status", "open"),
        sb.from("credits").select("id", { count: "exact", head: true }).eq("status", "open"),
      ]);
      setCounts({ people: people ?? 0, openInvoices: openInvoices ?? 0, openCredits: openCredits ?? 0 });
    })();
  }, [me?.staff]);

  if (!me) return null;
  if (!me.staff) return <NotStaff email={me.email} />;
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = me.name?.split(" ")[0];
  const tiles: { href: string; title: string; body: string; icon: LucideIcon }[] = [
    { href: "/brian", title: "Ask", body: "Ask anything by voice or text", icon: MessageCircle },
    { href: "/sale", title: "Sale day", body: "Check-in, clerking, invoices", icon: Gavel },
    { href: "/people", title: "People", body: counts ? `${counts.people.toLocaleString()} contacts` : "Customers and prospects", icon: Users },
    { href: "/herd", title: "Herd", body: "Every animal, EPDs and pedigree", icon: Wheat },
    { href: "/descriptions", title: "Descriptions", body: "Sale book write-ups", icon: PenLine },
    { href: "/history", title: "Sales history", body: "Every lot, buyer and price", icon: History },
    { href: "/reports", title: "Reports", body: "Balances due, buyer lists", icon: FileText },
    { href: "/credits", title: "Credits", body: counts ? `${counts.openCredits} open` : "Credits owed to customers", icon: HandCoins },
  ];
  const latest = stats[0];
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-6 md:py-10">
      <div>
        <p className="text-sm font-medium text-stone-500">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">{hello}{first ? `, ${first}` : ""}</h1>
      </div>

      {counts && counts.openInvoices > 0 && (
        <Link href="/reports#unpaid" className="flex items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 transition hover:bg-amber-100/60">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700"><CircleDollarSign className="h-5 w-5" /></span>
          <span className="flex-1 text-[15px] text-amber-900"><b>{counts.openInvoices} invoices</b> still have a balance due</span>
          <ChevronRight className="h-5 w-5 text-amber-700" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {tiles.map((t) => { const I = t.icon; return (
          <Link key={t.href} href={t.href} className="group rounded-2xl border border-stone-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md md:p-5">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white"><I className="h-5 w-5" /></span>
            <div className="text-[17px] font-semibold">{t.title}</div>
            <div className="mt-0.5 text-sm leading-snug text-stone-500">{t.body}</div>
          </Link>); })}
      </div>

      {latest && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {[["Last sale", String(latest.year)], ["Gross", money(latest.gross)], ["Lots sold", String(latest.sold)], ["Average", money(latest.sold ? latest.gross / latest.sold : 0)]].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white/60 px-5 py-4 ring-1 ring-stone-200/70">
              <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">{k}</div>
              <div className="mt-1 text-2xl font-bold tracking-tight">{v}</div>
            </div>
          ))}
        </div>
      )}

      {stats.length > 0 && (
        <section className="space-y-3">
          <h2 className="h2">Sale results by year</h2>
          <div className="table-wrap">
            <table className="grid-t">
              <thead><tr><th>Year</th><th className="text-right">Lots sold</th><th className="text-right">Buyers</th><th className="text-right">Gross</th><th className="text-right">Average</th></tr></thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.year}>
                    <td><Link className="font-semibold underline" href={`/history?year=${s.year}`}>{s.year}</Link></td>
                    <td className="text-right tabular-nums">{s.sold}</td><td className="text-right tabular-nums">{s.buyers}</td>
                    <td className="text-right tabular-nums">{money(s.gross)}</td><td className="text-right tabular-nums">{money(s.sold ? s.gross / s.sold : 0)}</td>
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
