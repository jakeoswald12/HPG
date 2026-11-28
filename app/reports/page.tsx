"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { money } from "@/lib/format";

type Cust = { person_id: string; first_name: string; last_name: string; first_year: number | null; last_year: number | null; head: number; total_spent: number; years_bought: number; city: string | null; state: string | null; phone: string | null; email: string | null };

function csv(rows: Record<string, unknown>[], name: string) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const body = [cols.join(","), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" }));
  a.download = name; a.click();
}

export default function Reports() {
  const [cust, setCust] = useState<Cust[]>([]);
  const [unpaid, setUnpaid] = useState<{ id: string; bill_to_name: string; amount_due: number; total: number; sale_events: { year: number }; bidders: { number: number } | null; person_id: string | null }[]>([]);
  const [report, setReport] = useState<"repeat" | "lapsed" | "top" | "prospects" | "state">("repeat");
  const [n, setN] = useState(2); const [since, setSince] = useState(new Date().getFullYear() - 3);
  useEffect(() => {
    (async () => {
      const sb = supabase();
      const all: Cust[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await sb.from("v_customer_summary").select("*").range(from, from + 999);
        all.push(...((data ?? []) as Cust[])); if (!data || data.length < 1000) break;
      }
      setCust(all);
      const { data: u } = await sb.from("invoices").select("id,bill_to_name,amount_due,total,person_id,sale_events(year),bidders(number)").gt("amount_due", 0.5).neq("status", "void").order("amount_due", { ascending: false });
      setUnpaid((u ?? []) as never);
    })();
  }, []);
  const thisYear = new Date().getFullYear();
  const list = useMemo(() => {
    const buyers = cust.filter((c) => c.head > 0);
    if (report === "repeat") return buyers.filter((c) => (c.last_year ?? 0) >= since && c.years_bought >= n).sort((a, b) => b.years_bought - a.years_bought || b.total_spent - a.total_spent);
    if (report === "lapsed") return buyers.filter((c) => (c.last_year ?? 0) < since).sort((a, b) => (b.last_year ?? 0) - (a.last_year ?? 0));
    if (report === "top") return [...buyers].sort((a, b) => b.total_spent - a.total_spent).slice(0, 100);
    if (report === "prospects") return cust.filter((c) => c.head === 0).sort((a, b) => a.last_name.localeCompare(b.last_name));
    return [...cust].sort((a, b) => (a.state ?? "zz").localeCompare(b.state ?? "zz") || a.last_name.localeCompare(b.last_name));
  }, [cust, report, n, since]);
  const byState = useMemo(() => { const m = new Map<string, number>(); cust.filter((c) => c.head > 0).forEach((c) => m.set(c.state ?? "?", (m.get(c.state ?? "?") ?? 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]); }, [cust]);

  async function mailing() {
    const { data } = await supabase().from("v_mailing_list").select("*").gte("last_year", thisYear - 5);
    csv((data ?? []).map((r: Record<string, unknown>) => ({ first_name: r.first_name, last_name: r.last_name, ranch: r.ranch, address: r.line1, city: r.city, state: r.state, zip: r.zip, last_purchase: r.last_year })), `hpg-aaa-mailing-list-${thisYear}.csv`);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:py-8">
      <h1 className="h1 page-title">Reports</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card"><div className="label">Customers</div><div className="text-2xl font-bold">{cust.filter((c) => c.head > 0).length}</div><div className="text-sm text-stone-500">have bought at least one animal</div></div>
        <div className="card"><div className="label">Prospects</div><div className="text-2xl font-bold">{cust.filter((c) => c.head === 0).length}</div><div className="text-sm text-stone-500">on the list, no purchase yet</div></div>
        <div className="card"><div className="label">Buyers by state</div><div className="text-sm">{byState.slice(0, 6).map(([s, c]) => `${s} ${c}`).join(" · ")}</div></div>
        <div className="card space-y-2"><div className="label">AAA catalog mailing list</div><button className="btn w-full" onClick={mailing}>Download CSV</button><div className="text-xs text-stone-500">Everyone who bought in the last 5 years, with mailing addresses.</div></div>
      </div>
      <div id="unpaid" className="card">
        <h2 className="h2 mb-2">Balances due ({unpaid.length})</h2>
        {unpaid.length === 0 ? <p className="text-stone-500">Nothing outstanding.</p> : (
          <table className="grid-t"><thead><tr><th>Year</th><th>Buyer</th><th>Total</th><th>Due</th><th></th></tr></thead>
            <tbody>{unpaid.map((u) => <tr key={u.id}><td>{u.sale_events.year}</td><td>{u.bill_to_name}{u.bidders ? ` (#${u.bidders.number})` : ""}</td><td>{money(u.total)}</td><td className="font-bold">{money(u.amount_due)}</td>
              <td>{u.bidders && <Link className="underline" href={`/sale/${u.sale_events.year}/invoices/${u.bidders.number}`}>Open</Link>}</td></tr>)}</tbody></table>
        )}
      </div>
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {([["repeat", "Repeat buyers"], ["lapsed", "Haven't been back"], ["top", "Top buyers"], ["prospects", "Prospects"], ["state", "Everyone by state"]] as const).map(([k, l]) =>
            <button key={k} className={`chip ${report === k ? "chip-on" : ""}`} onClick={() => setReport(k)}>{l}</button>)}
          <div className="flex w-full flex-wrap items-center gap-2 text-sm md:ml-auto md:w-auto">
            {(report === "repeat" || report === "lapsed") && <>Since <input className="input w-24" type="number" value={since} onChange={(e) => setSince(Number(e.target.value))} /></>}
            {report === "repeat" && <>in ≥ <input className="input w-16" type="number" value={n} onChange={(e) => setN(Number(e.target.value))} /> sales</>}
            <button className="btn-ghost" onClick={() => csv(list as never, `hpg-${report}.csv`)}>Export CSV</button>
          </div>
        </div>
        <div className="text-sm text-stone-500">{list.length} people</div>
        <div className="max-h-[60vh] overflow-auto">
          <table className="grid-t"><thead><tr><th>Name</th><th>Location</th><th>Phone</th><th>First</th><th>Last</th><th>Sales attended</th><th>Head</th><th className="text-right">Spent</th></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.person_id}><td><Link className="underline" href={`/people/${c.person_id}`}>{c.first_name} {c.last_name}</Link></td><td>{[c.city, c.state].filter(Boolean).join(", ")}</td><td>{c.phone}</td>
                <td>{c.first_year}</td><td>{c.last_year}</td><td>{c.years_bought}</td><td>{c.head}</td><td className="text-right">{money(c.total_spent)}</td></tr>))}</tbody></table>
        </div>
      </div>
    </div>
  );
}
