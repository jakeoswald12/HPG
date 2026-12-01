"use client";
import { peek, unpaidInvoices } from "@/lib/preload";
import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/format";
import { useSortable, SortTh } from "@/components/Sortable";

type Unpaid = { id: string; bill_to_name: string; amount_due: number; total: number; sale_events: { year: number }; bidders: { number: number } | null; person_id: string | null };

// Every unpaid invoice across all sales (not tied to the year picked on the page).
// Comes from the app-wide cache (preloaded when the app opens), so it shows instantly.
export default function BalancesDue() {
  const [unpaid, setUnpaid] = useState<Unpaid[]>(() => peek<Unpaid[]>("unpaidInvoices") ?? []);
  useEffect(() => { unpaidInvoices<Unpaid>().then(setUnpaid); }, []);
  const us = useSortable(unpaid, { year: (u) => u.sale_events.year, buyer: (u) => u.bill_to_name, total: (u) => Number(u.total), due: (u) => Number(u.amount_due) });
  return (
    <div id="unpaid" className="card scroll-mt-20">
      <h2 className="h2 mb-2">Balances due ({unpaid.length})</h2>
      {unpaid.length === 0 ? <p className="text-stone-500">Nothing outstanding.</p> : (
        <table className="grid-t"><thead><tr><SortTh k="year" sort={us.sort} onSort={us.toggle}>Year</SortTh><SortTh k="buyer" sort={us.sort} onSort={us.toggle}>Buyer</SortTh><SortTh k="total" sort={us.sort} onSort={us.toggle}>Total</SortTh><SortTh k="due" sort={us.sort} onSort={us.toggle}>Due</SortTh><th></th></tr></thead>
          <tbody>{us.sorted.map((u) => <tr key={u.id}><td>{u.sale_events.year}</td><td>{u.bill_to_name}{u.bidders ? ` (#${u.bidders.number})` : ""}</td><td>{money(u.total)}</td><td className="font-bold">{money(u.amount_due)}</td>
            <td>{u.bidders && <Link className="underline" href={`/sale/${u.sale_events.year}/invoices/${u.bidders.number}`}>Open</Link>}</td></tr>)}</tbody></table>
      )}
    </div>
  );
}
