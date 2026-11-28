"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useMe } from "@/lib/hooks";
import NotStaff from "@/components/NotStaff";
import { money } from "@/lib/format";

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
  const tiles = [
    { href: "/sale", title: "Sale day", body: "Check-in, clerking, invoices" },
    { href: "/people", title: "People", body: counts ? `${counts.people.toLocaleString()} contacts` : "Customers and prospects" },
    { href: "/history", title: "Sales history", body: "Every lot, buyer and price" },
    { href: "/private-treaty", title: "Private treaty", body: "Record a sale outside the auction" },
    { href: "/credits", title: "Credits", body: counts ? `${counts.openCredits} open` : "Credits owed to customers" },
    { href: "/reports", title: "Reports", body: "Repeat buyers, lapsed buyers, averages" },
    { href: "/brian", title: "Ask", body: "Ask a question by voice or text" },
  ];
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4">
      <h1 className="h1">Welcome back</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="card transition hover:border-neutral-900">
            <div className="text-lg font-semibold">{t.title}</div>
            <div className="text-sm text-neutral-500">{t.body}</div>
          </Link>
        ))}
      </div>
      {counts && counts.openInvoices > 0 && (
        <Link href="/reports#unpaid" className="card block border-amber-300 bg-amber-50">
          <b>{counts.openInvoices}</b> invoices still have a balance due →
        </Link>
      )}
      <div className="card">
        <h2 className="h2 mb-3">Sale results</h2>
        {stats.length === 0 ? <p className="text-neutral-500">No sales recorded yet.</p> : (
          <table className="grid-t">
            <thead><tr><th>Year</th><th>Lots sold</th><th>Buyers</th><th>Gross</th><th>Average</th></tr></thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.year}>
                  <td><Link className="underline" href={`/history?year=${s.year}`}>{s.year}</Link></td>
                  <td>{s.sold}</td><td>{s.buyers}</td><td>{money(s.gross)}</td><td>{money(s.sold ? s.gross / s.sold : 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
