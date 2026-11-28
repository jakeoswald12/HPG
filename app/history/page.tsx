"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { money } from "@/lib/format";

type Row = { id: string; price: number; channel: string; description: string | null; rights: string; notes: string | null;
  lots: { lot_number: string; breed: string | null; consignor: string; sale_order: number | null } | null;
  sale_events: { year: number; kind: string } | null;
  sale_buyers: { share_pct: number; people: { id: string; first_name: string; last_name: string } | null; ranches: { name: string } | null }[] };

export default function History() {
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [noSale, setNoSale] = useState<{ lot_number: string; pass_bid: number | null; notes: string | null }[]>([]);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"order" | "lot" | "price">("order");
  useEffect(() => {
    supabase().from("sale_events").select("year").eq("kind", "auction").order("year", { ascending: false }).then(({ data }: { data: { year: number }[] | null }) => {
      const ys = (data ?? []).map((d) => d.year); setYears(ys);
      const qy = Number(new URLSearchParams(window.location.search).get("year"));
      setYear(ys.includes(qy) ? qy : ys[0] ?? null);
    });
  }, []);
  useEffect(() => {
    if (!year) return;
    (async () => {
      const sb = supabase();
      const { data: evs } = await sb.from("sale_events").select("id").eq("year", year);
      const ids = (evs ?? []).map((e: { id: string }) => e.id);
      const { data } = await sb.from("sales").select("id,price,channel,description,rights,notes,lots(lot_number,breed,consignor,sale_order),sale_events(year,kind),sale_buyers(share_pct,people(id,first_name,last_name),ranches(name))").in("sale_event_id", ids);
      setRows((data ?? []) as unknown as Row[]);
      const { data: ns } = await sb.from("lots").select("lot_number,pass_bid,notes").in("sale_event_id", ids).eq("outcome", "no_sale");
      setNoSale(ns ?? []);
    })();
  }, [year]);
  const shown = useMemo(() => {
    const t = q.toLowerCase();
    const r = rows.filter((x) => !t || x.lots?.lot_number === q || x.sale_buyers.some((b) => `${b.people?.first_name} ${b.people?.last_name} ${b.ranches?.name ?? ""}`.toLowerCase().includes(t)) || (x.description ?? "").toLowerCase().includes(t));
    return r.sort((a, b) => sort === "price" ? b.price - a.price : sort === "lot" ? (parseInt(a.lots?.lot_number ?? "9999") - parseInt(b.lots?.lot_number ?? "9999")) : ((a.lots?.sale_order ?? 9999) - (b.lots?.sale_order ?? 9999)));
  }, [rows, q, sort]);
  const auction = rows.filter((r) => r.channel === "auction");
  const byBreed = (b: string) => { const r = auction.filter((x) => x.lots?.breed === b); return r.length ? `${r.length} ${b} · avg ${money(r.reduce((a, x) => a + Number(x.price), 0) / r.length)}` : null; };
  const gross = auction.reduce((a, x) => a + Number(x.price), 0);
  const pt = rows.filter((r) => r.channel === "private_treaty");
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 mr-auto">Sales history</h1>
        <div className="flex gap-1">{years.map((y) => <button key={y} className={y === year ? "btn" : "btn-ghost"} onClick={() => setYear(y)}>{y}</button>)}</div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <div className="card"><div className="label">Auction gross</div><div className="text-2xl font-bold">{money(gross)}</div><div className="text-sm text-neutral-500">{auction.length} lots · avg {money(auction.length ? gross / auction.length : 0)}</div></div>
        <div className="card"><div className="label">By breed</div><div className="text-sm">{byBreed("Angus") ?? ""}<br />{byBreed("SimAngus") ?? ""}</div></div>
        <div className="card"><div className="label">Private treaty</div><div className="text-2xl font-bold">{money(pt.reduce((a, x) => a + Number(x.price), 0))}</div><div className="text-sm text-neutral-500">{pt.length} sales</div></div>
        <div className="card"><div className="label">Top price</div><div className="text-2xl font-bold">{money(Math.max(0, ...auction.map((x) => Number(x.price))))}</div><div className="text-sm text-neutral-500">{noSale.length} lots didn&apos;t sell</div></div>
      </div>
      <div className="flex gap-2">
        <input className="input" placeholder="Filter by buyer, ranch or lot #" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-48" value={sort} onChange={(e) => setSort(e.target.value as never)}><option value="order">Sale order</option><option value="lot">Lot number</option><option value="price">Highest price</option></select>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="grid-t">
          <thead><tr><th>Order</th><th>Lot</th><th>Breed</th><th>Buyer</th><th>How</th><th className="text-right">Price</th><th>Note</th></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id}>
              <td className="text-neutral-400">{r.lots?.sale_order ?? ""}</td>
              <td className="font-mono font-bold">{r.lots?.lot_number ?? ""}</td>
              <td>{r.lots?.breed}{r.lots?.consignor && r.lots.consignor !== "HPG" ? ` · ${r.lots.consignor}` : ""}</td>
              <td>{r.sale_buyers.map((b, i) => <span key={i}>{i ? " & " : ""}{b.people ? <Link className="underline" href={`/people/${b.people.id}`}>{b.people.first_name} {b.people.last_name}</Link> : b.ranches?.name}</span>)}</td>
              <td>{r.channel === "private_treaty" ? "Private treaty" : "Auction"}{r.rights !== "full" ? ` · ${r.rights}` : ""}</td>
              <td className="text-right">{money(r.price)}</td>
              <td className="text-xs text-neutral-500">{r.description ?? r.notes}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
