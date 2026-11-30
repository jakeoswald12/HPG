"use client";
// Buyer matching on a contact: what this buyer leans toward (from the EPDs of every bull they've bought, against the
// average High Point bull) and the catalog lots that fit that taste best, with one tap to add a lot to Brian's suggestions.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Plus, Target } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { geneticsData, peek } from "@/lib/preload";
import type { AnimalRow } from "@/lib/animals";
import { TRAIT, epd, type Eval } from "@/lib/traits";
import { cosine, profile, traitStats } from "@/lib/genetics";
import { Diverging } from "@/components/Bars";
import { WEB_CATALOG_YEAR } from "@/lib/web";

const TRAITS = ["CED", "BW", "WW", "YW", "Milk", "Doc", "Marb", "RE", "$M", "$W", "$B"];
type SaleRow = { animal_id: string; eval: Eval | null };
type G = { animals: AnimalRow[]; sales: SaleRow[] };
type CatLot = { id: string; lot_number: string; name: string | null; breed: string | null; animal_id: string | null };
type Bought = { year: number; animal_id: string | null };

/** How strongly a buyer leans on a trait, in standard deviations from the average High Point bull. */
function lean(z: number) {
  const a = Math.abs(z);
  if (a < 0.25) return { word: "No preference", tone: "text-stone-400" };
  const dir = z > 0 ? "higher" : "lower";
  return a >= 0.6 ? { word: `Strongly ${dir}`, tone: "font-semibold" } : { word: `Somewhat ${dir}`, tone: "" };
}

export default function BuyerMatch({ personId }: { personId: string }) {
  const [g, setG] = useState<G | undefined>(() => peek<G>("genetics"));
  const [bought, setBought] = useState<Bought[] | null>(null);
  const [lots, setLots] = useState<CatLot[]>([]);
  const [picks, setPicks] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  const loadPicks = useCallback(async () => {
    const { data } = await supabase().from("staff_picks").select("catalog_lot_id").eq("person_id", personId);
    setPicks(new Set((data ?? []).map((r: { catalog_lot_id: string }) => r.catalog_lot_id)));
  }, [personId]);

  useEffect(() => {
    geneticsData<AnimalRow, SaleRow, unknown>().then((d) => setG(d as unknown as G));
    supabase().from("v_purchases").select("year,animal_id").eq("person_id", personId).then(({ data }: { data: unknown }) => setBought((data ?? []) as Bought[]));
    supabase().from("catalog_lots").select("id,lot_number,name,breed,animal_id").eq("sale_year", WEB_CATALOG_YEAR).neq("gender", "Cow").not("animal_id", "is", null)
      .then(({ data }: { data: unknown }) => setLots((data ?? []) as CatLot[]));
    loadPicks();
    const on = () => loadPicks();
    window.addEventListener("hp:picks", on);
    return () => window.removeEventListener("hp:picks", on);
  }, [personId, loadPicks]);

  const m = useMemo(() => {
    if (!g || !bought) return null;
    const byId = new Map(g.animals.map((a) => [a.id, a]));
    const evalOf = (id: string | null) => (id ? byId.get(id)?.eval ?? null : null);
    const mine = bought.map((b) => evalOf(b.animal_id)).filter((e): e is Eval => !!e && TRAITS.some((t) => epd(e, t) != null));
    // Most bulls bought in a single year sets how many lots to suggest (at least 4).
    const perYear = new Map<number, number>();
    bought.forEach((b) => perYear.set(b.year, (perYear.get(b.year) ?? 0) + 1));
    const most = Math.max(0, ...perYear.values());
    const count = Math.max(4, most);
    if (!mine.length) return { mine: 0, most, count, leans: [], best: [] };
    // "Average High Point bull" = every sold bull plus this catalog.
    const lotEvals = lots.map((l) => ({ l, e: evalOf(l.animal_id) })).filter((x): x is { l: CatLot; e: Eval } => !!x.e);
    const stats = traitStats([...g.sales.map((s) => s.eval).filter((e): e is Eval => !!e), ...lotEvals.map((x) => x.e)], TRAITS);
    const p = profile(mine, TRAITS, stats);
    const leans = TRAITS.map((t, i) => ({ t, z: p[i] })).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    const ownIds = new Set(bought.map((b) => b.animal_id));
    const best = lotEvals.filter((x) => !ownIds.has(x.l.animal_id))
      .map((x) => ({ ...x, pct: Math.round(Math.max(0, cosine(p, profile([x.e], TRAITS, stats))) * 100) }))
      .sort((a, b) => b.pct - a.pct).slice(0, count);
    return { mine: mine.length, most, count, leans, best };
  }, [g, bought, lots]);

  async function toggle(l: CatLot) {
    setBusy(l.id);
    const sb = supabase();
    if (picks.has(l.id)) await sb.from("staff_picks").delete().eq("person_id", personId).eq("catalog_lot_id", l.id);
    else { const { data: me } = await sb.auth.getUser(); await sb.from("staff_picks").upsert({ person_id: personId, catalog_lot_id: l.id, note: null, created_by: me.user?.email ?? null }); }
    await loadPicks(); setBusy(null);
    window.dispatchEvent(new Event("hp:picks"));
  }

  if (!m || !bought?.length) return null; // prospects and loading: nothing to match on
  return (
    <div className="card md:col-span-3 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="h2 flex items-center gap-2"><Target className="h-5 w-5 text-stone-400" /> Buyer matching</h2>
        <span className="text-sm text-stone-500">From {m.mine} bull{m.mine === 1 ? "" : "s"} with EPDs · most in one year: {m.most}</span>
      </div>
      {m.mine === 0 ? <p className="text-stone-500">None of the bulls this buyer has bought have EPDs loaded, so there&apos;s nothing to match on yet.</p> : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="min-w-0">
            <h3 className="mb-1 font-semibold">Leans toward</h3>
            <p className="mb-2 text-xs text-stone-500">The bulls they&apos;ve picked, against the average High Point bull.{m.mine < 3 && " Based on only a few bulls, so read it loosely."}</p>
            <table className="grid-t"><tbody>{m.leans.map(({ t, z }) => { const l = lean(z); const good = TRAIT[t]?.dir ? (TRAIT[t].dir * z > 0 ? "better" : "worse") : null; return (
              <tr key={t}><td className="py-1 whitespace-nowrap"><b>{t}</b> <span className="text-xs text-stone-500">{TRAIT[t]?.label}</span></td>
                <td className={`text-sm whitespace-nowrap ${l.tone}`} title={good && Math.abs(z) >= 0.25 ? `${good} than the average HPG bull` : undefined}>{l.word}</td>
                <td className="w-2/5 px-2"><Diverging value={z} max={1.5} /></td></tr>); })}</tbody></table>
          </div>
          <div className="min-w-0">
            <h3 className="mb-1 font-semibold">Best-fit lots, {WEB_CATALOG_YEAR} catalog</h3>
            <p className="mb-2 text-xs text-stone-500">Top {m.count}: at least 4, or the most bulls they&apos;ve bought in one year. Match is how closely the lot&apos;s EPDs line up with what they lean toward.</p>
            {m.best.length === 0 ? <p className="text-stone-500">No catalog lots with EPDs loaded yet.</p> : (
              <table className="grid-t"><thead><tr><th>Lot</th><th>Bull</th><th className="text-right">Match</th><th></th></tr></thead>
                <tbody>{m.best.map(({ l, pct }) => { const on = picks.has(l.id); return (
                  <tr key={l.id}><td className="font-semibold tabular-nums">{l.lot_number}</td>
                    <td><Link className="underline" href={`/animals/${l.animal_id}`}>{l.name ?? `Lot ${l.lot_number}`}</Link> <span className="text-xs text-stone-400">{l.breed}</span></td>
                    <td className="text-right tabular-nums">{pct}%</td>
                    <td className="text-right"><button type="button" disabled={busy === l.id} onClick={() => toggle(l)}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs ${on ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-stone-200 bg-white hover:bg-stone-50"}`}
                      title={on ? "In Brian's suggestions. Tap to remove." : "Add to Brian's suggestions on their website list"}>
                      {on ? <><Check className="h-3.5 w-3.5" /> Suggested</> : <><Plus className="h-3.5 w-3.5" /> Brian&apos;s suggestion</>}</button></td></tr>); })}</tbody></table>)}
          </div>
        </div>
      )}
    </div>
  );
}
