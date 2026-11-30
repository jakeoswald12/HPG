"use client";
import { cachedPeople, onPeople, refreshPeople } from "@/lib/people";
import { peek, unpaidInvoices } from "@/lib/preload";
import { Segmented } from "@/components/DataTable";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { money } from "@/lib/format";
import { useSortable, SortTh } from "@/components/Sortable";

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
  type Unpaid = { id: string; bill_to_name: string; amount_due: number; total: number; sale_events: { year: number }; bidders: { number: number } | null; person_id: string | null };
  // Both come from the app-wide caches (preloaded when the app opens), so this tab opens instantly.
  const [cust, setCust] = useState<Cust[]>(() => (cachedPeople() ?? []) as Cust[]);
  const [unpaid, setUnpaid] = useState<Unpaid[]>(() => peek<Unpaid[]>("unpaidInvoices") ?? []);
  const [report, setReport] = useState<"repeat" | "due" | "lapsed" | "top" | "prospects" | "state">("repeat");
  const [n, setN] = useState(2); const [since, setSince] = useState(new Date().getFullYear() - 3);
  useEffect(() => {
    const off = onPeople((r) => setCust(r as Cust[]));
    refreshPeople().then((r) => setCust(r as Cust[]));
    unpaidInvoices<Unpaid>().then(setUnpaid);
    return off;
  }, []);
  // The next sale is this coming spring once the current one is past (April on).
  const nextYear = new Date().getMonth() >= 3 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  const list = useMemo(() => {
    const buyers = cust.filter((c) => c.head > 0);
    if (report === "repeat") return buyers.filter((c) => (c.last_year ?? 0) >= since && c.years_bought >= n).sort((a, b) => b.years_bought - a.years_bought || b.total_spent - a.total_spent);
    if (report === "due") return buyers.filter((c) => c.last_year != null && nextYear - c.last_year >= 3 && nextYear - c.last_year <= 5).sort((a, b) => (a.last_year ?? 0) - (b.last_year ?? 0) || b.head - a.head);
    if (report === "lapsed") return buyers.filter((c) => (c.last_year ?? 0) < since).sort((a, b) => (b.last_year ?? 0) - (a.last_year ?? 0));
    if (report === "top") return [...buyers].sort((a, b) => b.total_spent - a.total_spent).slice(0, 100);
    if (report === "prospects") return cust.filter((c) => c.head === 0).sort((a, b) => a.last_name.localeCompare(b.last_name));
    return [...cust].sort((a, b) => (a.state ?? "zz").localeCompare(b.state ?? "zz") || a.last_name.localeCompare(b.last_name));
  }, [cust, report, n, since, nextYear]);
  const us = useSortable(unpaid, { year: (u) => u.sale_events.year, buyer: (u) => u.bill_to_name, total: (u) => Number(u.total), due: (u) => Number(u.amount_due) });
  const ls = useSortable(list, { name: (c) => `${c.last_name} ${c.first_name}`, loc: (c) => [c.state, c.city].filter(Boolean).join(" "), phone: (c) => c.phone, first: (c) => c.first_year, last: (c) => c.last_year, sales: (c) => c.years_bought, head: (c) => c.head, spent: (c) => Number(c.total_spent) });



  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
      <h1 className="h1 page-title">Reports</h1>
      <div className="grid grid-cols-2 gap-3">
        <div className="card"><div className="label">Customers</div><div className="text-2xl font-bold">{cust.filter((c) => c.head > 0).length}</div><div className="text-sm text-stone-500">have bought at least one animal</div></div>
        <div className="card"><div className="label">Prospects</div><div className="text-2xl font-bold">{cust.filter((c) => c.head === 0).length}</div><div className="text-sm text-stone-500">on the list, no purchase yet</div></div>
      </div>
      <div id="unpaid" className="card">
        <h2 className="h2 mb-2">Balances due ({unpaid.length})</h2>
        {unpaid.length === 0 ? <p className="text-stone-500">Nothing outstanding.</p> : (
          <table className="grid-t"><thead><tr><SortTh k="year" sort={us.sort} onSort={us.toggle}>Year</SortTh><SortTh k="buyer" sort={us.sort} onSort={us.toggle}>Buyer</SortTh><SortTh k="total" sort={us.sort} onSort={us.toggle}>Total</SortTh><SortTh k="due" sort={us.sort} onSort={us.toggle}>Due</SortTh><th></th></tr></thead>
            <tbody>{us.sorted.map((u) => <tr key={u.id}><td>{u.sale_events.year}</td><td>{u.bill_to_name}{u.bidders ? ` (#${u.bidders.number})` : ""}</td><td>{money(u.total)}</td><td className="font-bold">{money(u.amount_due)}</td>
              <td>{u.bidders && <Link className="underline" href={`/sale/${u.sale_events.year}/invoices/${u.bidders.number}`}>Open</Link>}</td></tr>)}</tbody></table>
        )}
      </div>
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="-mx-1 max-w-full overflow-x-auto px-1 py-0.5"><Segmented label="Report" value={report} onChange={setReport} options={[["repeat", "Repeat buyers"], ["due", "Due for a replacement bull"], ["lapsed", "Haven't been back"], ["top", "Top buyers"], ["prospects", "Prospects"], ["state", "Everyone by state"]] as const} /></div>
          <div className="flex w-full flex-wrap items-center gap-2 text-sm md:ml-auto md:w-auto">
            {(report === "repeat" || report === "lapsed") && <>Since <input className="input w-24" type="number" value={since} onChange={(e) => setSince(Number(e.target.value))} /></>}
            {report === "repeat" && <>in ≥ <input className="input w-16" type="number" value={n} onChange={(e) => setN(Number(e.target.value))} /> sales</>}
            <button className="btn-ghost" onClick={() => csv(list as never, `hpg-${report}.csv`)}>Export CSV</button>
          </div>
        </div>
        <div className="text-sm text-stone-500">{list.length} people{report === "due" && ` · last bought 3–5 sales ago (${nextYear - 5}–${nextYear - 3}). A good list for a call or a catalog before the ${nextYear} sale.`}</div>
        <div className="max-h-[60vh] overflow-auto">
          <table className="grid-t"><thead><tr>{([["name","Name"],["loc","Location"],["phone","Phone"],["first","First"],["last","Last"],["sales","Sales attended"],["head","Head"]] as const).map(([k,l]) => <SortTh key={k} k={k} sort={ls.sort} onSort={ls.toggle}>{l}</SortTh>)}<SortTh k="spent" sort={ls.sort} onSort={ls.toggle} right>Spent</SortTh></tr></thead>
            <tbody>{ls.sorted.map((c) => (
              <tr key={c.person_id}><td><Link className="underline" href={`/people/${c.person_id}`}>{c.first_name} {c.last_name}</Link></td><td>{[c.city, c.state].filter(Boolean).join(", ")}</td><td>{c.phone}</td>
                <td>{c.first_year}</td><td>{c.last_year}</td><td>{c.years_bought}</td><td>{c.head}</td><td className="text-right">{money(c.total_spent)}</td></tr>))}</tbody></table>
        </div>
      </div>
    </div>
  );
}
