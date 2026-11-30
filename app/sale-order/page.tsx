"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { GripVertical, Sparkles } from "lucide-react";
import type { HA } from "@/lib/analytics";
import { herdAnalytics, peek } from "@/lib/preload";
import { SALE_YEAR, breedLabel, cachedLineup, estPrice, lotOrder, moveToLot, saleLineup, setInSale, setOrder, suggestOrder, type Lineup } from "@/lib/sale";
import { TableBox } from "@/components/DataTable";
import { TRAIT, epd, fmt } from "@/lib/traits";
import { shortDate } from "@/lib/format";
import { useLotInterest } from "@/lib/web";

/* Sale order for the upcoming sale. Drag a row (or click its lot number and type) to move a bull;
   every lot after it renumbers itself. Bulls are shown in breed runs so you can see how the breeds alternate. */

const COLS = ["CED", "BW", "WW", "YW", "Marb", "$B"];
const usd = (n: number) => `$${(Math.round(n / 250) * 250).toLocaleString()}`;

export default function SaleOrder() {
  const interest = useLotInterest();
  const [herd, setHerd] = useState<HA[] | null>(() => peek<HA[]>("herdAnalytics") ?? null);
  const [lineup, setLineup] = useState<Lineup | undefined>(() => cachedLineup());
  const [order, setOrd] = useState<string[] | null>(null); // local copy while dragging/saving
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [chunk, setChunk] = useState({ angus: 0, sim: 6 });
  const autoDone = useRef(false);

  useEffect(() => { herdAnalytics().then(setHerd); saleLineup(SALE_YEAR, true).then(setLineup).catch((e) => setErr(String(e.message ?? e))); }, []);
  const byId = useMemo(() => new Map((herd ?? []).map((a) => [a.id, a])), [herd]);
  const inSale = useMemo(() => (lineup ? lotOrder(lineup).filter((id) => byId.has(id)) : []), [lineup, byId]);
  const numbered = order ?? inSale.filter((id) => lineup?.get(id)?.lot_number != null);
  const unnumbered = inSale.filter((id) => lineup?.get(id)?.lot_number == null);
  const out = useMemo(() => (lineup ? [...lineup.values()].filter((r) => !r.in_sale && byId.has(r.animal_id)).map((r) => byId.get(r.animal_id)!)
    .sort((a, b) => (a.tattoo ?? "").localeCompare(b.tattoo ?? "", undefined, { numeric: true })) : []), [lineup, byId]);

  async function run(fn: () => Promise<Lineup>) {
    setBusy(true); setErr(null);
    try { setLineup(await fn()); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); setOrd(null); }
  }
  const suggest = () => suggestOrder(inSale.map((id) => byId.get(id)!).filter(Boolean), chunk);

  // First visit with nothing numbered yet: fill in the suggested order automatically.
  useEffect(() => {
    if (autoDone.current || !herd || !lineup || busy) return;
    if (inSale.length && !inSale.some((id) => lineup.get(id)?.lot_number != null)) { autoDone.current = true; run(() => setOrder(suggest())); }
  }, [herd, lineup]); // eslint-disable-line react-hooks/exhaustive-deps

  const drop = (to: number) => {
    if (!dragId) return;
    const cur = numbered.filter((id) => id !== dragId);
    cur.splice(Math.min(to, cur.length), 0, dragId);
    setDragId(null); setOverIdx(null); setOrd(cur);
    run(() => setOrder(cur));
  };

  const counts = useMemo(() => {
    const bulls = inSale.map((id) => byId.get(id)).filter(Boolean) as HA[];
    return { all: bulls.length, sim: bulls.filter((b) => breedLabel(b) === "SimAngus").length };
  }, [inSale, byId]);

  if (!herd || !lineup) return <div className="p-6">{err ? <span className="text-red-700">{err}</span> : "Loading the sale order…"}</div>;

  // Breed runs: consecutive lots of the same breed, with a header between runs.
  const rows = numbered.map((id, i) => ({ id, i, a: byId.get(id)! })).filter((r) => r.a);
  // Totals for the numbered lots, pinned under the table.
  const avgOf = (vals: (number | null | undefined)[]) => { const v = vals.filter((x): x is number => x != null && Number.isFinite(x)); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
  const avgEpd = (k: string) => { const v = avgOf(rows.map((r) => epd(r.a.eval, k))); if (v == null) return "—"; const dec = TRAIT[k]?.decimals ?? 2; const d = k.startsWith("$") ? 0 : dec === 0 ? 1 : dec; return `${v > 0 && !k.startsWith("$") ? "+" : ""}${k.startsWith("$") ? "$" : ""}${v.toFixed(d)}`; };
  const prices = rows.filter((r) => r.a.eval).map((r) => estPrice(r.a));
  const priceTotal = prices.reduce((t, x) => t + x, 0);
  const saves = rows.map((r) => interest?.get(r.id)?.favorites ?? 0);
  const savesTotal = saves.reduce((t, x) => t + x, 0);
  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-3 px-4 py-6 md:h-dvh md:px-5 md:py-8">
      <h1 className="h1 page-title">Sale Order</h1>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <div className="text-sm text-stone-600"><b className="text-stone-900">{counts.all}</b> bulls in the {SALE_YEAR} sale · {counts.all - counts.sim} Angus · {counts.sim} SimAngus</div>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-1.5 text-stone-600">Angus per run <input type="number" min={0} className="input min-h-9 w-16 py-1 text-sm" placeholder="auto" value={chunk.angus || ""} onChange={(e) => setChunk({ ...chunk, angus: +e.target.value })} /></label>
          <label className="flex items-center gap-1.5 text-stone-600">SimAngus per run <input type="number" min={1} className="input min-h-9 w-16 py-1 text-sm" value={chunk.sim} onChange={(e) => setChunk({ ...chunk, sim: Math.max(1, +e.target.value) })} /></label>
          <button className="btn-ghost min-h-9 py-1.5 text-sm" disabled={busy || !inSale.length}
            onClick={() => { if (confirm("Replace the current lot order with a suggested one? Best bulls first, breeds in alternating runs.")) run(() => setOrder(suggest())); }}>
            <Sparkles className="h-4 w-4" />Suggest order
          </button>
        </div>
      </div>
      <p className="shrink-0 text-sm text-stone-500">Drag a row or click a lot number and type a new one. The rest of the lot numbers will adjust dynamically. You can also mark bulls as in or out of the sale in the second column.</p>
      {err && <div className="shrink-0 text-sm text-red-700">{err}</div>}

      <TableBox>
        <table className="grid-t">
          <thead><tr><th className="w-8" /><th>Lot</th><th>Sale</th><th>Tattoo</th><th>Name</th><th>Born</th><th>Sire</th>{COLS.map((k) => <th key={k} className="text-right">{k}</th>)}<th className="text-right">Est. price</th><th className="text-right" title="People who saved him on the website (views in the tooltip)">♥ Saves</th></tr></thead>
          <tbody onDragOver={(e) => e.preventDefault()}>
            {rows.map(({ id, i, a }) => {
              const breed = breedLabel(a);
              const newRun = i === 0 || breedLabel(rows[i - 1].a) !== breed;
              const runEnd = rows.findIndex((r, k) => k > i && breedLabel(r.a) !== breed);
              const last = runEnd === -1 ? rows.length : runEnd;
              return (
                <Fragment key={id}>
                  {newRun && (
                    <tr className="!bg-transparent hover:!bg-transparent"><td colSpan={9 + COLS.length} className={`!border-b-0 px-3 pb-1 ${i ? "pt-5" : "pt-2"}`}>
                      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${breed === "Angus" ? "bg-stone-100 text-stone-700 ring-stone-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>{breed}</span>
                      <span className="ml-2 text-xs text-stone-500">Lots {i + 1}–{last} · {last - i} bulls</span>
                    </td></tr>
                  )}
                  <tr draggable onDragStart={(e) => { setDragId(id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDragId(null); setOverIdx(null); }}
                    onDragOver={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setOverIdx(e.clientY < r.top + r.height / 2 ? i : i + 1); }}
                    onDrop={(e) => { e.preventDefault(); const to = overIdx ?? i; drop(dragId && numbered.indexOf(dragId) < to ? to - 1 : to); }}
                    className={`cursor-grab ${dragId === id ? "opacity-40" : ""} ${overIdx === i && dragId !== id ? "shadow-[inset_0_2px_0_#44403c]" : ""} ${overIdx === i + 1 && i === rows.length - 1 && dragId !== id ? "shadow-[inset_0_-2px_0_#44403c]" : ""}`}>
                    <td className="text-stone-300"><GripVertical className="h-4 w-4" /></td>
                    <td><LotInput lot={i + 1} onSave={(n) => run(() => moveToLot(id, n))} /></td>
                    <td><InOut inSale onClick={() => run(() => setInSale(id, false))} disabled={busy} /></td>
                    <td className="tabular-nums">{a.tattoo}</td>
                    <td className="whitespace-nowrap"><Link className="font-medium underline" href={`/animals/${id}`}>{a.name ?? "(no name)"}</Link></td>
                    <td className="whitespace-nowrap text-stone-600">{shortDate(a.birth_date)}</td>
                    <td className="max-w-48 truncate text-xs text-stone-600" title={a.sire_label ?? ""}>{a.sire_label}</td>
                    {COLS.map((k) => <td key={k} className="text-right text-xs tabular-nums">{fmt(k, epd(a.eval, k))}</td>)}
                    <td className="text-right text-xs tabular-nums text-stone-600">{a.eval ? usd(estPrice(a)) : ""}</td>
                    <td className="text-right text-xs tabular-nums" title={interest?.get(id) ? `${interest.get(id)!.viewers} looked at him online` : ""}>{interest?.get(id)?.favorites || ""}</td>
                  </tr>
                </Fragment>
              );
            })}
            {out.length > 0 && <>
              <tr className="!bg-transparent hover:!bg-transparent"><td colSpan={9 + COLS.length} className="!border-b-0 px-3 pb-1 pt-5">
                <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-500 ring-1 ring-inset ring-stone-200">Out of the sale</span>
                <span className="ml-2 text-xs text-stone-500">{out.length} bulls · mark one In and he goes to the end of the order</span>
              </td></tr>
              {out.map((a) => (
                <tr key={a.id} className="text-stone-400">
                  <td /><td className="text-sm">—</td>
                  <td><InOut inSale={false} onClick={() => run(() => setInSale(a.id, true))} disabled={busy} /></td>
                  <td className="tabular-nums">{a.tattoo}</td>
                  <td className="whitespace-nowrap"><Link className="underline" href={`/animals/${a.id}`}>{a.name ?? "(no name)"}</Link></td>
                  <td className="whitespace-nowrap">{shortDate(a.birth_date)}</td>
                  <td className="max-w-48 truncate text-xs">{a.sire_label}</td>
                  {COLS.map((k) => <td key={k} className="text-right text-xs tabular-nums">{fmt(k, epd(a.eval, k))}</td>)}
                  <td className="text-right text-xs tabular-nums">{a.eval ? usd(estPrice(a)) : ""}</td>
                  <td className="text-right text-xs tabular-nums">{interest?.get(a.id)?.favorites || ""}</td>
                </tr>
              ))}
            </>}
            {!rows.length && <tr><td colSpan={9 + COLS.length} className="py-6 text-center text-stone-500">{inSale.length ? "Numbering the bulls…" : `No bulls are marked In for the ${SALE_YEAR} sale yet.`}</td></tr>}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="sticky bottom-0 z-[1] bg-white shadow-[inset_0_1px_0_#d6d3d1]">
              <tr className="font-semibold text-stone-900">
                <td className="!border-b-0" />
                <td colSpan={6} className="!border-b-0 whitespace-nowrap">{rows.length} lots <span className="font-normal text-stone-500">· averages and totals</span></td>
                {COLS.map((k) => <td key={k} className="!border-b-0 text-right text-xs tabular-nums" title={`Average ${k}`}>{avgEpd(k)}</td>)}
                <td className="!border-b-0 text-right text-xs tabular-nums">
                  <div title="Average est. price per bull">{prices.length ? `${usd(priceTotal / prices.length)} avg` : "—"}</div>
                  <div className="font-normal text-stone-500" title="All lots added up">{prices.length ? `${usd(priceTotal)} total` : ""}</div>
                </td>
                <td className="!border-b-0 text-right text-xs tabular-nums">
                  <div title="Average saves per bull">{interest ? `${(savesTotal / rows.length).toFixed(1)} avg` : "—"}</div>
                  <div className="font-normal text-stone-500" title="Saves across all lots">{interest ? `${savesTotal.toLocaleString()} total` : ""}</div>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </TableBox>

      {unnumbered.length > 0 && rows.length > 0 && (
        <div className="card shrink-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="h2">In the sale, no lot number yet ({unnumbered.length})</h2>
            <button className="btn-ghost ml-auto min-h-9 py-1.5 text-sm" disabled={busy} onClick={() => run(() => setOrder([...numbered, ...unnumbered]))}>Add them to the end</button>
          </div>
          <div className="flex flex-wrap gap-1.5 text-sm">{unnumbered.map((id) => { const a = byId.get(id); return a && <Link key={id} href={`/animals/${id}`} className="rounded-md bg-stone-100 px-2 py-0.5 hover:bg-stone-200">{a.tattoo} {a.name}</Link>; })}</div>
        </div>
      )}
      <p className="shrink-0 text-xs text-stone-400">Est. price is a rough guide from the &ldquo;What Buyers Pay For&rdquo; model (weaning weight, YW, CED, Marbling, Docility, fall-born). Suggested order puts the highest first within each breed.</p>
    </div>
  );
}

function LotInput({ lot, onSave }: { lot: number; onSave: (n: number) => void }) {
  const [v, setV] = useState<string | null>(null);
  if (v === null) return <button type="button" onClick={() => setV(String(lot))} title="Click to type a new lot number" className="min-w-9 rounded-md px-1.5 py-0.5 text-left font-semibold tabular-nums hover:bg-stone-100">{lot}</button>;
  const save = () => { const n = Number(v); setV(null); if (Number.isFinite(n) && n >= 1 && n !== lot) onSave(n); };
  return <input autoFocus type="number" min={1} className="w-16 rounded-md border border-stone-300 px-1.5 py-0.5 tabular-nums outline-none focus:ring-4 focus:ring-stone-100" value={v}
    onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(null); }} />;
}

function InOut({ inSale, onClick, disabled }: { inSale: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={inSale ? "In the sale. Click to take him out" : "Out of the sale. Click to put him back in"}
      className={`rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset transition ${inSale ? "bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100" : "bg-stone-50 text-stone-500 ring-stone-200 hover:bg-stone-100"}`}>
      {inSale ? "In" : "Out"}
    </button>
  );
}
