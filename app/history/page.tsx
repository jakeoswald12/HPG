"use client";
import { historyIndex, historyYear, peek } from "@/lib/preload";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SortTh, compareValues, type SortState } from "@/components/Sortable";
import { useEffect, useMemo, useState } from "react";
import { money } from "@/lib/format";
import BalancesDue from "@/components/BalancesDue";

type Row = { id: string; price: number; channel: string; description: string | null; rights: string; notes: string | null; interest_label: string | null;
  lots: { lot_number: string; lot_code: string | null; lot_key: number | null; breed: string | null; consignor: string; sale_order: number | null;
    animals: { id: string; name: string | null; tattoo: string | null; reg_no: string | null; association: string | null } | null } | null;
  sale_events: { year: number; kind: string } | null;
  sale_buyers: { share_pct: number; people: { id: string; first_name: string; last_name: string } | null; ranches: { name: string } | null }[] };

export default function History() {
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [noSale, setNoSale] = useState<{ lot_number: string; pass_bid: number | null; notes: string | null }[]>([]);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"order" | "lot" | "price">("order");
  const [page, setPage] = useState(0);
  const [hsort, setHsort] = useState<SortState>(null);
  const toggle = (key: string) => setHsort((s) => s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: ["bull", "breed", "buyer", "how"].includes(key) ? "asc" : "desc" });
  useEffect(() => { setPage(0); }, [q, sort, year, hsort]);
  // Years and each year's results come from the app-wide cache (the latest year is preloaded when the app opens).
  useEffect(() => {
    const qy = Number(new URLSearchParams(window.location.search).get("year"));
    const pick = (h: { years: number[]; latest: number | null }) => { setYears(h.years); setYear((y) => y ?? (h.years.includes(qy) ? qy : h.latest)); };
    const c = peek<{ years: number[]; latest: number | null }>("historyIndex"); if (c) pick(c);
    historyIndex().then(pick);
  }, []);
  useEffect(() => {
    if (!year) return;
    type NS = { lot_number: string; pass_bid: number | null; notes: string | null };
    const show = (d: { rows: Row[]; noSale: NS[] }) => { setRows(d.rows); setNoSale(d.noSale); };
    const c = peek<{ rows: Row[]; noSale: NS[] }>(`history:${year}`); if (c) show(c);
    historyYear<Row, NS>(year).then(show);
  }, [year]);
  const shown = useMemo(() => {
    const t = q.toLowerCase();
    const code = t.replace(/\s/g, "");
    const r = rows.filter((x) => !t || x.lots?.lot_number === q || x.lots?.lot_code === code || String(x.lots?.lot_key ?? "") === code
      || [x.lots?.animals?.name, x.lots?.animals?.tattoo, x.lots?.animals?.reg_no].some((v) => (v ?? "").toLowerCase().includes(t))
      || x.sale_buyers.some((b) => `${b.people?.first_name} ${b.people?.last_name} ${b.ranches?.name ?? ""}`.toLowerCase().includes(t)) || (x.description ?? "").toLowerCase().includes(t));
    if (hsort) {
      const buyer = (x: Row) => x.sale_buyers.map((b) => b.people ? `${b.people.last_name} ${b.people.first_name}` : b.ranches?.name ?? "").join(" ");
      const get = (x: Row): unknown => hsort.key === "order" ? x.lots?.sale_order : hsort.key === "lot" ? (x.lots?.lot_number ? parseInt(x.lots.lot_number) : null)
        : hsort.key === "bull" ? x.lots?.animals?.name : hsort.key === "breed" ? x.lots?.breed : hsort.key === "buyer" ? buyer(x) : hsort.key === "how" ? x.channel : Number(x.price);
      return r.sort((a, b) => compareValues(get(a), get(b), hsort.dir));
    }
    return r.sort((a, b) => sort === "price" ? b.price - a.price : sort === "lot" ? (parseInt(a.lots?.lot_number ?? "9999") - parseInt(b.lots?.lot_number ?? "9999")) : ((a.lots?.sale_order ?? 9999) - (b.lots?.sale_order ?? 9999)));
  }, [rows, q, sort, hsort]);
  const pages = Math.max(1, Math.ceil(shown.length / 50));
  const slice = shown.slice(page * 50, page * 50 + 50);
  const go = (p: number) => { setPage(Math.max(0, Math.min(pages - 1, p))); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const auction = rows.filter((r) => r.channel === "auction");
  const byBreed = (b: string) => { const r = auction.filter((x) => x.lots?.breed === b); return r.length ? `${r.length} ${b} · avg ${money(r.reduce((a, x) => a + Number(x.price), 0) / r.length)}` : null; };
  const gross = auction.reduce((a, x) => a + Number(x.price), 0);
  const pt = rows.filter((r) => r.channel === "private_treaty");
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1 page-title">Sales history</h1>
        <select className="input w-auto min-w-36 text-lg font-semibold md:ml-auto" value={year ?? ""} onChange={(e) => setYear(Number(e.target.value))} aria-label="Sale year">
          {years.map((y) => <option key={y} value={y}>{y} sale</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card"><div className="label">Auction gross</div><div className="text-2xl font-bold tracking-tight">{money(gross)}</div><div className="text-sm text-stone-500">{auction.length} lots · avg {money(auction.length ? gross / auction.length : 0)}</div></div>
        <div className="card"><div className="label">By breed</div><div className="text-sm">{byBreed("Angus") ?? ""}<br />{byBreed("SimAngus") ?? ""}</div></div>
        <div className="card"><div className="label">Private treaty</div><div className="text-2xl font-bold tracking-tight">{money(pt.reduce((a, x) => a + Number(x.price), 0))}</div><div className="text-sm text-stone-500">{pt.length} sales</div></div>
        <div className="card"><div className="label">Top price</div><div className="text-2xl font-bold tracking-tight">{money(Math.max(0, ...auction.map((x) => Number(x.price))))}</div><div className="text-sm text-stone-500">{noSale.length} lots didn&apos;t sell</div></div>
      </div>
      <BalancesDue />
      <div className="flex flex-col gap-2 sm:flex-row">
        <input className="input" placeholder="Buyer, ranch, lot (10 or 26-10), bull name, tattoo or reg #" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input sm:w-48" value={sort} onChange={(e) => { setSort(e.target.value as never); setHsort(null); }}><option value="order">Sale order</option><option value="lot">Lot number</option><option value="price">Highest price</option></select>
      </div>
      <div className="table-wrap">
        <table className="grid-t">
          <thead><tr><SortTh k="order" sort={hsort} onSort={toggle}>Order</SortTh><SortTh k="lot" sort={hsort} onSort={toggle}>Lot</SortTh><SortTh k="bull" sort={hsort} onSort={toggle}>Bull</SortTh><SortTh k="breed" sort={hsort} onSort={toggle}>Breed</SortTh><SortTh k="buyer" sort={hsort} onSort={toggle}>Buyer</SortTh><SortTh k="how" sort={hsort} onSort={toggle}>How</SortTh><SortTh k="price" sort={hsort} onSort={toggle} right>Price</SortTh><th>Note</th></tr></thead>
          <tbody>{slice.map((r) => (
            <tr key={r.id}>
              <td className="text-stone-400">{r.lots?.sale_order ?? ""}</td>
              <td className="font-mono font-bold whitespace-nowrap">{r.lots?.lot_code ?? r.lots?.lot_number ?? ""}</td>
              <td>{r.lots?.animals ? <Link className="underline" href={`/animals/${r.lots.animals.id}`}>{r.lots.animals.name}</Link> : <span className="text-xs text-amber-700">{r.lots ? "not linked" : ""}</span>}
                {r.lots?.animals && <div className="text-xs text-stone-500">{r.lots.animals.tattoo ? `Tattoo ${r.lots.animals.tattoo} · ` : ""}{r.lots.animals.association} {r.lots.animals.reg_no}</div>}</td>
              <td>{r.lots?.breed}{r.lots?.consignor && r.lots.consignor !== "HPG" ? ` · ${r.lots.consignor}` : ""}</td>
              <td>{r.sale_buyers.map((b, i) => <span key={i}>{i ? " & " : ""}{b.people ? <Link className="underline" href={`/people/${b.people.id}`}>{b.people.first_name} {b.people.last_name}</Link> : b.ranches?.name}</span>)}</td>
              <td>{r.channel === "private_treaty" ? "Private treaty" : "Auction"}{r.interest_label ? ` · ${r.interest_label}` : ""}{r.sale_buyers.length > 1 ? " · split" : ""}</td>
              <td className="text-right">{money(r.price)}</td>
              <td className="wrap text-xs text-stone-500">{r.description ?? r.notes}</td>
            </tr>))}</tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <button className="btn-ghost" disabled={page === 0} onClick={() => go(page - 1)}><ChevronLeft className="h-5 w-5" />Previous</button>
          <span className="text-sm text-stone-500">{page * 50 + 1}–{Math.min(shown.length, page * 50 + 50)} of {shown.length}</span>
          <button className="btn-ghost" disabled={page >= pages - 1} onClick={() => go(page + 1)}>Next<ChevronRight className="h-5 w-5" /></button>
        </div>
      )}
    </div>
  );
}
