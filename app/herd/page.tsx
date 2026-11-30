"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cachedHerd, onHerd, refreshHerd, type HerdRow } from "@/lib/animals";
import { KEY_TRAITS, epd, fmt } from "@/lib/traits";
import { shortDate } from "@/lib/format";
import { Search } from "lucide-react";
import { ListPage, PAGE_SIZE as PAGE, Pager, Segmented, TableBox } from "@/components/DataTable";
import { SALE_YEAR, cachedLineup, moveToLot, saleLineup, setInSale, setManyInSale, type Lineup } from "@/lib/sale";
import { SortTh, compareValues, type SortState } from "@/components/Sortable";
import { useLotInterest } from "@/lib/web";
import { Heart } from "lucide-react";
import { useCached } from "@/lib/cache";
import { landData, pastureLabel } from "@/lib/pasture";
import PastureSelect from "@/components/pasture/PastureSelect";
import MoveForm from "@/components/pasture/MoveForm";
import BulkBar, { AllBox, bulkBtn } from "@/components/BulkBar";

export default function Herd() {
  const [rows, setRows] = useState<HerdRow[] | null>(null);
  const [q, setQ] = useState("");
  const [origin, setOrigin] = useState<"all" | "ours" | "outside">("ours");
  const [sex, setSex] = useState<"all" | "bull" | "female">("all");
  const [when, setWhen] = useState<"all" | "current">("all");
  const [sort, setSortState] = useState<NonNullable<SortState>>({ key: "birth_date", dir: "desc" });
  const textKeys = ["name", "reg_no", "tattoo", "sire", "sale", "lot", "pasture"];
  const toggle = (key: string) => setSortState((s) => s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: textKeys.includes(key) ? "asc" : "desc" });
  const [page, setPage] = useState(0);
  const land = useCached("land", () => landData());
  const [pf, setPf] = useState("all"); // pasture filter: "all", "" = none, or a pasture id
  const [picks, setPicks] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<null | "move">(null);
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  useEffect(() => { if (!bulkMsg) return; const t = setTimeout(() => setBulkMsg(null), 6000); return () => clearTimeout(t); }, [bulkMsg]);
  const pick = (id: string) => setPicks((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const clearPicks = () => { setPicks(new Set()); setBulk(null); };
  useEffect(() => { const c = cachedHerd(); if (c) setRows(c); const off = onHerd(setRows); refreshHerd().then(setRows); return off; }, []);
  // The upcoming sale's lineup (In/Out and lot numbers), shown as two extra columns when looking at bulls.
  const [lineup, setLineup] = useState<Lineup | undefined>(() => cachedLineup());
  useEffect(() => { saleLineup().then(setLineup).catch(() => {}); }, []);
  const saleCols = sex === "bull";
  const interest = useLotInterest();
  useEffect(() => { setPage(0); }, [q, origin, sex, when, sort, pf]);

  const shown = useMemo(() => {
    if (!rows) return [];
    const t = q.toLowerCase();
    return rows.filter((a) =>
      (origin === "all" || (origin === "ours" ? a.status !== "reference" : a.status === "reference")) &&
      (sex === "all" || a.sex === sex) &&
      (when === "all" || a.current) &&
      (pf === "all" || (pf === "" ? !a.pasture_id : a.pasture_id === pf)) &&
      (!t || [a.name, a.reg_no, a.tattoo, a.sire_name, a.sire_label].some((x) => (x ?? "").toLowerCase().includes(t))))
      .sort((a, b) => {
        const get = (r: HerdRow): unknown => sort.key === "birth_date" ? r.birth_date : sort.key === "name" ? r.name : sort.key === "reg_no" ? r.reg_no : sort.key === "tattoo" ? r.tattoo
          : sort.key === "sire" ? (r.sire_label ?? r.sire_name) : sort.key === "sale" ? (lineup?.get(r.id)?.in_sale ? 0 : 1)
          : sort.key === "pasture" ? (pastureLabel(r.pasture_id, land) || null) : sort.key === "lot" ? (lineup?.get(r.id)?.in_sale ? lineup?.get(r.id)?.lot_number : null) : sort.key === "favs" ? (interest?.get(r.id)?.favorites ?? 0) : epd(r.eval, sort.key);
        return compareValues(get(a), get(b), sort.dir);
      });
  }, [rows, q, origin, sex, when, sort, lineup, interest, pf, land]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const slice = shown.slice(page * PAGE, page * PAGE + PAGE);
  const go = (p: number) => { setPage(Math.max(0, Math.min(pages - 1, p))); if (window.innerWidth < 768) window.scrollTo({ top: 0 }); };

  return (
    <ListPage>
      <h1 className="h1 page-title">Herd</h1>
      {rows && rows.length === 0 && (
        <div className="card space-y-2">
          <h2 className="h2">No animal data yet</h2>
          <p>Animal data loads from AAA every week. Check back after the next refresh.</p>
        </div>
      )}
      {rows && rows.length > 0 && <>
        <div className="shrink-0 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
              <input className="input pl-11" placeholder="Search name, reg #, tattoo or sire" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="Origin" value={origin} onChange={setOrigin} options={[["all", "All"], ["ours", "Our animals"], ["outside", "Outside sires & dams"]] as const} />
            <Segmented label="Sex" value={sex} onChange={setSex} options={[["all", "All"], ["bull", "Bulls"], ["female", "Females"]] as const} />
            <Segmented label="Time" value={when} onChange={setWhen} options={[["all", "All time"], ["current", "Current herd"]] as const} />
            <PastureSelect land={land} value={pf} onChange={setPf} allowAll="Any pasture" none="On no pasture" className="min-h-9 w-auto rounded-lg py-1.5 text-sm" />
            {when === "current" && <span className="text-xs text-stone-400">Unsold animals born in the last 30 months, plus cows that calved in the last 2 years.</span>}
          </div>
        </div>
        <BulkBar count={picks.size} noun="animal" onClear={clearPicks}
          panel={bulk === "move" ? <MoveForm ids={[...picks]} hasCows={rows.some((a) => picks.has(a.id) && a.sex === "female")}
            onDone={async (n) => { await refreshHerd(true); setBulkMsg(`Moved ${n} animal${n === 1 ? "" : "s"}.`); clearPicks(); }} /> : undefined}>
          <button className={bulkBtn(bulk === "move")} onClick={() => setBulk(bulk === "move" ? null : "move")}>Move to pasture</button>
          <button className={bulkBtn()} onClick={async () => { const ids = rows.filter((a) => picks.has(a.id) && a.sex === "bull").map((a) => a.id); if (!ids.length) { setBulkMsg("None of those are bulls."); return; } try { setLineup(await setManyInSale(ids, true)); setBulkMsg(`${ids.length} bull${ids.length === 1 ? "" : "s"} put in the ${SALE_YEAR} sale.`); } catch (e) { setBulkMsg(e instanceof Error ? e.message : String(e)); } }}>Put in {SALE_YEAR} sale</button>
          <button className={bulkBtn()} onClick={async () => { const ids = rows.filter((a) => picks.has(a.id) && a.sex === "bull").map((a) => a.id); if (!ids.length) { setBulkMsg("None of those are bulls."); return; } try { setLineup(await setManyInSale(ids, false)); setBulkMsg(`${ids.length} bull${ids.length === 1 ? "" : "s"} taken out of the sale.`); } catch (e) { setBulkMsg(e instanceof Error ? e.message : String(e)); } }}>Take out of sale</button>
        </BulkBar>
        {bulkMsg && <p className="shrink-0 text-sm text-stone-600">{bulkMsg}</p>}
        <TableBox resetKey={`${page}|${q}|${origin}|${sex}|${when}|${sort.key}|${sort.dir}|${pf}`}>
          <table className="grid-t">
            <thead><tr><th className="w-8"><AllBox total={shown.length} picked={shown.filter((a) => picks.has(a.id)).length} onAll={(on) => setPicks((cur) => { const n = new Set(cur); shown.forEach((a) => on ? n.add(a.id) : n.delete(a.id)); return n; })} /></th><SortTh k="name" sort={sort} onSort={toggle}>Name</SortTh><SortTh k="reg_no" sort={sort} onSort={toggle}>Reg #</SortTh><SortTh k="tattoo" sort={sort} onSort={toggle}>Tattoo</SortTh><SortTh k="birth_date" sort={sort} onSort={toggle}>Born</SortTh><SortTh k="pasture" sort={sort} onSort={toggle}>Pasture</SortTh><SortTh k="sire" sort={sort} onSort={toggle}>Sire</SortTh>{saleCols && <><SortTh k="sale" sort={sort} onSort={toggle}>{SALE_YEAR} Sale</SortTh><SortTh k="lot" sort={sort} onSort={toggle}>Lot #</SortTh><SortTh k="favs" sort={sort} onSort={toggle} right><span title="People who saved him on the website"><Heart className="inline h-3.5 w-3.5" /></span></SortTh></>}{KEY_TRAITS.map((k) => <SortTh key={k} k={k} sort={sort} onSort={toggle} right>{k}</SortTh>)}</tr></thead>
            <tbody>{slice.map((a) => (
              <tr key={a.id} className={picks.has(a.id) ? "bg-stone-50" : ""}>
                <td><input type="checkbox" aria-label={`Select ${a.name ?? a.tattoo ?? ""}`} className="h-4 w-4 align-middle" checked={picks.has(a.id)} onChange={() => pick(a.id)} /></td>
                <td className="whitespace-nowrap"><Link className="font-medium underline" href={`/animals/${a.id}`}>{a.name ?? "(no name)"}</Link></td><td className="font-mono text-xs text-stone-500">{a.reg_no}</td><td>{a.tattoo}</td><td className="whitespace-nowrap text-stone-600">{shortDate(a.birth_date)}</td>
                <td className="max-w-44 truncate text-xs text-stone-600" title={pastureLabel(a.pasture_id, land)}>{pastureLabel(a.pasture_id, land)}</td>
                <td className="max-w-48 truncate text-xs text-stone-600" title={a.sire_label ?? a.sire_name ?? ""}>{a.sire_label ?? a.sire_name}</td>
                {saleCols && <><td><SaleCell id={a.id} lineup={lineup} onChange={setLineup} /></td><td><LotCell id={a.id} lineup={lineup} onChange={setLineup} /></td><td className="text-right text-xs tabular-nums" title={interest?.get(a.id) ? `${interest.get(a.id)!.viewers} looked at him online` : ""}>{interest?.get(a.id)?.favorites || ""}</td></>}
                {KEY_TRAITS.map((k) => <td key={k} className="text-right text-xs tabular-nums">{fmt(k, epd(a.eval, k))}</td>)}
              </tr>))}
              {!slice.length && <tr><td colSpan={7 + (saleCols ? 3 : 0) + KEY_TRAITS.length} className="py-6 text-center text-stone-500">No animals match.</td></tr>}
            </tbody>
          </table>
        </TableBox>
        <Pager page={page} total={shown.length} onPage={go} noun="animals" />
      </>}
    </ListPage>
  );
}

/* Click to switch a bull In or Out of the upcoming sale. */
function SaleCell({ id, lineup, onChange }: { id: string; lineup?: Lineup; onChange: (l: Lineup) => void }) {
  const [busy, setBusy] = useState(false);
  const inSale = !!lineup?.get(id)?.in_sale;
  return (
    <button type="button" disabled={busy || !lineup} title={inSale ? "In the sale. Click to take him out" : "Not in the sale. Click to put him in"}
      onClick={async () => { setBusy(true); try { onChange(await setInSale(id, !inSale)); } finally { setBusy(false); } }}
      className={`rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset transition ${busy ? "opacity-50" : ""} ${inSale ? "bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100" : "bg-stone-50 text-stone-500 ring-stone-200 hover:bg-stone-100"}`}>
      {inSale ? "In" : "Out"}
    </button>
  );
}

/* Click to type a lot number. Saving it slots the bull in there and renumbers everyone after him. */
function LotCell({ id, lineup, onChange }: { id: string; lineup?: Lineup; onChange: (l: Lineup) => void }) {
  const r = lineup?.get(id);
  const lot = r?.in_sale ? r.lot_number : null;
  const [v, setV] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const n = Number(v);
    setV(null);
    if (!v || !Number.isFinite(n) || n < 1 || n === lot) return;
    setBusy(true); try { onChange(await moveToLot(id, n)); } finally { setBusy(false); }
  };
  if (v !== null) return <input autoFocus type="number" min={1} className="w-16 rounded-md border border-stone-300 px-1.5 py-0.5 text-sm tabular-nums outline-none focus:ring-4 focus:ring-stone-100" value={v}
    onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(null); }} />;
  return (
    <button type="button" disabled={busy || !lineup} onClick={() => setV(lot ? String(lot) : "")} title="Click to set the lot number"
      className={`min-w-10 rounded-md px-1.5 py-0.5 text-left text-sm tabular-nums transition hover:bg-stone-100 ${busy ? "opacity-50" : ""} ${lot ? "font-semibold text-stone-900" : "text-stone-300"}`}>
      {lot ?? "—"}
    </button>
  );
}
