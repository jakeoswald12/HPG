"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/* Tap a column header to sort by it. Numbers and dates sort most-to-least on the first tap,
   text sorts A–Z; a second tap flips it. Blanks always go to the bottom. */

export type SortDir = "asc" | "desc";
export type SortState = { key: string; dir: SortDir } | null;
type Getter<T> = (row: T) => unknown;

const isBlank = (v: unknown) => v == null || v === "" || (typeof v === "number" && !Number.isFinite(v));

export function compareValues(a: unknown, b: unknown, dir: SortDir) {
  if (isBlank(a) && isBlank(b)) return 0;
  if (isBlank(a)) return 1;
  if (isBlank(b)) return -1;
  const n = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
  return dir === "asc" ? n : -n;
}

export function useSortable<T>(rows: T[], getters: Record<string, Getter<T>>, initial: SortState = null) {
  const [sort, setSort] = useState<SortState>(initial);
  const sorted = useMemo(() => {
    if (!sort || !getters[sort.key]) return rows;
    const g = getters[sort.key];
    return [...rows].sort((a, b) => compareValues(g(a), g(b), sort.dir));
  }, [rows, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (key: string) => {
    const sample = rows.map((r) => getters[key]?.(r)).find((v) => !isBlank(v));
    const firstDir: SortDir = typeof sample === "string" && !/^\d{4}-\d{2}/.test(sample) ? "asc" : "desc";
    setSort((s) => (s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir }));
  };
  return { sorted, sort, setSort, toggle };
}

export function SortTh({ k, sort, onSort, children, right, className = "" }: { k: string; sort: SortState; onSort: (k: string) => void; children: ReactNode; right?: boolean; className?: string }) {
  const on = sort?.key === k;
  return (
    <th className={`${right ? "text-right" : ""} ${className}`} aria-sort={on ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(k)}
        className={`inline-flex items-center gap-0.5 uppercase tracking-wider transition hover:text-stone-900 ${right ? "flex-row-reverse" : ""} ${on ? "text-stone-900" : ""}`}>
        {children}
        <span className="inline-flex w-3.5 justify-center">{on ? (sort!.dir === "asc" ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : null}</span>
      </button>
    </th>
  );
}
