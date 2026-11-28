"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cachedHerd, onHerd, refreshHerd, type HerdRow } from "@/lib/animals";
import { KEY_TRAITS, epd, fmt } from "@/lib/traits";
import { shortDate } from "@/lib/format";
import { Search } from "lucide-react";

export default function Herd() {
  const [rows, setRows] = useState<HerdRow[] | null>(null);
  const [q, setQ] = useState(""); const [sex, setSex] = useState("all"); const [show, setShow] = useState<"herd" | "all">("herd");
  const [sort, setSort] = useState("birth_date");
  useEffect(() => { const c = cachedHerd(); if (c) setRows(c); const off = onHerd(setRows); refreshHerd().then(setRows); return off; }, []);
  const shown = useMemo(() => {
    if (!rows) return [];
    const t = q.toLowerCase();
    return rows.filter((a) => (show === "all" || a.status !== "reference") && (sex === "all" || a.sex === sex) &&
      (!t || [a.name, a.reg_no, a.tattoo, a.sire_name, a.sire_label].some((x) => (x ?? "").toLowerCase().includes(t))))
      .sort((a, b) => sort === "birth_date" ? (b.birth_date ?? "").localeCompare(a.birth_date ?? "") : (epd(b.eval, sort) ?? -1e9) - (epd(a.eval, sort) ?? -1e9));
  }, [rows, q, sex, show, sort]);
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">Herd</h1>
        <div className="flex gap-2"><Link className="btn-ghost" href="/genetics">Genetics analysis</Link><Link className="btn" href="/herd/import">Load AAA / catalog data</Link></div>
      </div>
      {rows && rows.length === 0 && (
        <div className="card space-y-2">
          <h2 className="h2">No animal data yet</h2>
          <p>Load each year&apos;s data from AAA (or the Angus Media sale book export) and every bull gets his pedigree, EPDs and sale record linked by lot number.</p>
          <Link className="btn" href="/herd/import">Load data</Link>
        </div>
      )}
      {rows && rows.length > 0 && <>
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
            <input className="input pl-11" placeholder="Search name, reg #, tattoo or sire" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {([["all", "All"], ["bull", "Bulls"], ["female", "Females"]] as const).map(([k, l]) => <button key={k} className={`chip ${sex === k ? "chip-on" : ""}`} onClick={() => setSex(k)}>{l}</button>)}
            <span className="mx-1 h-6 w-px bg-stone-200" />
            {([["herd", "Our animals"], ["all", "Include outside sires & dams"]] as const).map(([k, l]) => <button key={k} className={`chip ${show === k ? "chip-on" : ""}`} onClick={() => setShow(k)}>{l}</button>)}
            <select className="input ml-auto w-auto min-w-44" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="birth_date">Youngest first</option>{KEY_TRAITS.map((k) => <option key={k} value={k}>Highest {k}</option>)}</select>
          </div>
          <div className="text-sm text-stone-500">{shown.length.toLocaleString()} animals{shown.length > 500 ? " · showing the first 500" : ""}</div>
        </div>
        <div className="table-wrap">
          <table className="grid-t">
            <thead><tr><th>Name</th><th>Reg #</th><th>Tattoo</th><th>Born</th><th>Sire</th>{KEY_TRAITS.map((k) => <th key={k} className="text-right">{k}</th>)}</tr></thead>
            <tbody>{shown.slice(0, 500).map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap"><Link className="font-medium underline" href={`/animals/${a.id}`}>{a.name ?? "(no name)"}</Link></td><td className="font-mono text-xs text-stone-500">{a.reg_no}</td><td>{a.tattoo}</td><td className="whitespace-nowrap text-stone-600">{shortDate(a.birth_date)}</td>
                <td className="max-w-48 truncate text-xs text-stone-600" title={a.sire_label ?? a.sire_name ?? ""}>{a.sire_label ?? a.sire_name}</td>
                {KEY_TRAITS.map((k) => <td key={k} className="text-right text-xs tabular-nums">{fmt(k, epd(a.eval, k))}</td>)}
              </tr>))}</tbody>
          </table>
        </div>
      </>}
    </div>
  );
}
