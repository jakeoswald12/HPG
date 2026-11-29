"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cachedHerd, onHerd, refreshHerd, type HerdRow } from "@/lib/animals";
import { KEY_TRAITS, epd, fmt } from "@/lib/traits";
import { shortDate } from "@/lib/format";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { SortTh, compareValues, type SortState } from "@/components/Sortable";

const PAGE = 50;

function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([k, l]) => <button key={k} className={`chip ${value === k ? "chip-on" : ""}`} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

export default function Herd() {
  const [rows, setRows] = useState<HerdRow[] | null>(null);
  const [q, setQ] = useState("");
  const [origin, setOrigin] = useState<"all" | "ours" | "outside">("ours");
  const [sex, setSex] = useState<"all" | "bull" | "female">("all");
  const [when, setWhen] = useState<"all" | "current">("all");
  const [sort, setSortState] = useState<NonNullable<SortState>>({ key: "birth_date", dir: "desc" });
  const textKeys = ["name", "reg_no", "tattoo", "sire"];
  const toggle = (key: string) => setSortState((s) => s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: textKeys.includes(key) ? "asc" : "desc" });
  const [page, setPage] = useState(0);
  useEffect(() => { const c = cachedHerd(); if (c) setRows(c); const off = onHerd(setRows); refreshHerd().then(setRows); return off; }, []);
  useEffect(() => { setPage(0); }, [q, origin, sex, when, sort]);

  const shown = useMemo(() => {
    if (!rows) return [];
    const t = q.toLowerCase();
    return rows.filter((a) =>
      (origin === "all" || (origin === "ours" ? a.status !== "reference" : a.status === "reference")) &&
      (sex === "all" || a.sex === sex) &&
      (when === "all" || a.current) &&
      (!t || [a.name, a.reg_no, a.tattoo, a.sire_name, a.sire_label].some((x) => (x ?? "").toLowerCase().includes(t))))
      .sort((a, b) => {
        const get = (r: HerdRow): unknown => sort.key === "birth_date" ? r.birth_date : sort.key === "name" ? r.name : sort.key === "reg_no" ? r.reg_no : sort.key === "tattoo" ? r.tattoo
          : sort.key === "sire" ? (r.sire_label ?? r.sire_name) : epd(r.eval, sort.key);
        return compareValues(get(a), get(b), sort.dir);
      });
  }, [rows, q, origin, sex, when, sort]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const slice = shown.slice(page * PAGE, page * PAGE + PAGE);
  const go = (p: number) => { setPage(Math.max(0, Math.min(pages - 1, p))); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-5 md:py-10">
      <h1 className="h1 page-title">Herd</h1>
      {rows && rows.length === 0 && (
        <div className="card space-y-2">
          <h2 className="h2">No animal data yet</h2>
          <p>Animal data loads from AAA every week. Check back after the next refresh.</p>
        </div>
      )}
      {rows && rows.length > 0 && <>
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
            <input className="input pl-11" placeholder="Search name, reg #, tattoo or sire" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Chips value={origin} onChange={setOrigin} options={[["all", "All"], ["ours", "Our animals"], ["outside", "Outside sires & dams"]] as const} />
          <Chips value={sex} onChange={setSex} options={[["all", "All"], ["bull", "Bulls"], ["female", "Females"]] as const} />
          <Chips value={when} onChange={setWhen} options={[["all", "All time"], ["current", "Current herd"]] as const} />
          <select className="input w-auto min-w-48" value={["name", "reg_no", "tattoo", "sire"].includes(sort.key) ? "birth_date" : sort.key} onChange={(e) => setSortState({ key: e.target.value, dir: "desc" })} aria-label="Sort">
            <option value="birth_date">Youngest first</option>{KEY_TRAITS.map((k) => <option key={k} value={k}>Highest {k}</option>)}
          </select>
          <div className="text-sm text-stone-500">
            {shown.length.toLocaleString()} animals{shown.length > PAGE ? ` · showing ${page * PAGE + 1}–${Math.min(shown.length, (page + 1) * PAGE)}` : ""}
            {when === "current" && <span className="block text-xs text-stone-400">Current herd: unsold animals born in the last 30 months, plus cows that have calved in the last 2 years.</span>}
          </div>
        </div>
        <div className="table-wrap">
          <table className="grid-t">
            <thead><tr><SortTh k="name" sort={sort} onSort={toggle}>Name</SortTh><SortTh k="reg_no" sort={sort} onSort={toggle}>Reg #</SortTh><SortTh k="tattoo" sort={sort} onSort={toggle}>Tattoo</SortTh><SortTh k="birth_date" sort={sort} onSort={toggle}>Born</SortTh><SortTh k="sire" sort={sort} onSort={toggle}>Sire</SortTh>{KEY_TRAITS.map((k) => <SortTh key={k} k={k} sort={sort} onSort={toggle} right>{k}</SortTh>)}</tr></thead>
            <tbody>{slice.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap"><Link className="font-medium underline" href={`/animals/${a.id}`}>{a.name ?? "(no name)"}</Link></td><td className="font-mono text-xs text-stone-500">{a.reg_no}</td><td>{a.tattoo}</td><td className="whitespace-nowrap text-stone-600">{shortDate(a.birth_date)}</td>
                <td className="max-w-48 truncate text-xs text-stone-600" title={a.sire_label ?? a.sire_name ?? ""}>{a.sire_label ?? a.sire_name}</td>
                {KEY_TRAITS.map((k) => <td key={k} className="text-right text-xs tabular-nums">{fmt(k, epd(a.eval, k))}</td>)}
              </tr>))}
              {!slice.length && <tr><td colSpan={5 + KEY_TRAITS.length} className="py-6 text-center text-stone-500">No animals match.</td></tr>}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-between gap-3">
            <button className="btn-ghost" disabled={page === 0} onClick={() => go(page - 1)}><ChevronLeft className="h-5 w-5" />Previous</button>
            <span className="text-sm text-stone-500">Page {page + 1} of {pages}</span>
            <button className="btn-ghost" disabled={page >= pages - 1} onClick={() => go(page + 1)}>Next<ChevronRight className="h-5 w-5" /></button>
          </div>
        )}
      </>}
    </div>
  );
}
