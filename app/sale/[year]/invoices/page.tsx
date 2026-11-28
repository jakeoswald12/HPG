"use client";
import { use, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { useLive, useSaleEvent } from "@/lib/hooks";
import { money } from "@/lib/format";

type Row = { number: number; name: string; lots: number; gross: number; status: string | null; total: number | null; due: number | null };

export default function Invoices({ params }: { params: Promise<{ year: string }> }) {
  const year = Number(use(params).year);
  const { ev } = useSaleEvent(year);
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  useLive(["sales", "invoices", "bidders"], async () => {
    if (!ev) return;
    const sb = supabase();
    const [b, s, i] = await Promise.all([
      sb.from("bidders").select("id,number,name_on_record").eq("sale_event_id", ev.id),
      sb.from("sales").select("bidder_id,price").eq("sale_event_id", ev.id),
      sb.from("invoices").select("bidder_id,status,total,amount_due").eq("sale_event_id", ev.id),
    ]);
    const out: Row[] = [];
    for (const bd of b.data ?? []) {
      const ss = (s.data ?? []).filter((x: { bidder_id: string }) => x.bidder_id === bd.id);
      if (!ss.length) continue;
      const inv = (i.data ?? []).find((x: { bidder_id: string }) => x.bidder_id === bd.id);
      out.push({ number: bd.number, name: bd.name_on_record ?? "", lots: ss.length, gross: ss.reduce((a: number, x: { price: number }) => a + Number(x.price), 0),
        status: inv?.status ?? null, total: inv?.total ?? null, due: inv?.amount_due ?? null });
    }
    setRows(out.sort((a, b) => a.number - b.number));
  }, "inv-" + (ev?.id ?? ""));
  const shown = rows.filter((r) => !q || String(r.number).startsWith(q) || r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Invoices · {year}</h1>
        <input className="input w-64" placeholder="Buyer # or name" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="grid-t">
          <thead><tr><th>Buyer #</th><th>Name</th><th>Lots</th><th>Gross</th><th>Invoice</th><th>Total</th><th>Due</th><th></th></tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.number}>
                <td className="font-mono font-bold">{r.number}</td><td>{r.name}</td><td>{r.lots}</td><td>{money(r.gross)}</td>
                <td>{r.status ? <span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.status === "paid" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>{r.status}</span> : <span className="text-xs text-neutral-400">not started</span>}</td>
                <td>{money(r.total)}</td><td>{money(r.due)}</td>
                <td><Link className="btn py-1" href={`/sale/${year}/invoices/${r.number}`}>Open</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="p-6 text-neutral-500">No purchases recorded yet.</p>}
      </div>
    </div>
  );
}
