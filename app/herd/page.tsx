"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { loadAll, type AnimalRow } from "@/lib/animals";
import { KEY_TRAITS, epd, fmt } from "@/lib/traits";

export default function Herd() {
  const [rows, setRows] = useState<AnimalRow[] | null>(null);
  const [q, setQ] = useState(""); const [sex, setSex] = useState("all"); const [show, setShow] = useState<"herd" | "all">("herd");
  const [sort, setSort] = useState("birth_date");
  useEffect(() => { loadAll<AnimalRow>("v_animal_latest").then(setRows); }, []);
  const shown = useMemo(() => {
    if (!rows) return [];
    const t = q.toLowerCase();
    return rows.filter((a) => (show === "all" || a.status !== "reference") && (sex === "all" || a.sex === sex) &&
      (!t || [a.name, a.reg_no, a.tattoo, a.sire_name, a.sire_label].some((x) => (x ?? "").toLowerCase().includes(t))))
      .sort((a, b) => sort === "birth_date" ? (b.birth_date ?? "").localeCompare(a.birth_date ?? "") : (epd(b.eval, sort) ?? -1e9) - (epd(a.eval, sort) ?? -1e9));
  }, [rows, q, sex, show, sort]);
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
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
        <div className="flex flex-wrap gap-2">
          <input className="input w-72" placeholder="Name, reg #, tattoo or sire" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input w-36" value={sex} onChange={(e) => setSex(e.target.value)}><option value="all">All</option><option value="bull">Bulls</option><option value="female">Females</option></select>
          <select className="input w-56" value={show} onChange={(e) => setShow(e.target.value as never)}><option value="herd">Our animals</option><option value="all">Include outside sires & dams</option></select>
          <select className="input w-48" value={sort} onChange={(e) => setSort(e.target.value)}><option value="birth_date">Youngest first</option>{KEY_TRAITS.map((k) => <option key={k} value={k}>Highest {k}</option>)}</select>
          <span className="self-center text-sm text-neutral-500">{shown.length} animals</span>
        </div>
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="grid-t">
            <thead><tr><th>Name</th><th>Reg #</th><th>Tattoo</th><th>Born</th><th>Sire</th>{KEY_TRAITS.map((k) => <th key={k} className="text-right">{k}</th>)}</tr></thead>
            <tbody>{shown.slice(0, 500).map((a) => (
              <tr key={a.id}>
                <td><Link className="underline" href={`/animals/${a.id}`}>{a.name ?? "(no name)"}</Link></td><td className="font-mono text-xs">{a.reg_no}</td><td>{a.tattoo}</td><td>{a.birth_date}</td>
                <td className="text-xs">{a.sire_label ?? a.sire_name}</td>
                {KEY_TRAITS.map((k) => <td key={k} className="text-right font-mono text-xs">{fmt(k, epd(a.eval, k))}</td>)}
              </tr>))}</tbody>
          </table>
        </div>
      </>}
    </div>
  );
}
