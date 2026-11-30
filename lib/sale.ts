"use client";
import { supabase } from "@/lib/supabase/client";
import { invalidate, load, peek } from "@/lib/cache";
import { PD } from "@/lib/insights/priceDriversData";
import type { Eval } from "@/lib/traits";

/* The upcoming bull sale: who's in it and in what lot order.
   - Bulls raised here, born in the sale's window (Aug 1 two years before → Jul 31 the year before) and not sold
     are In by default. Anyone can be marked In or Out (sale_entries table).
   - Lot numbers are always 1..n with no gaps. Moving one bull renumbers everyone after it (set_sale_order). */

/** The next February sale: from April on, it's next year's. */
export function upcomingSaleYear(d = new Date()) { return d.getMonth() >= 3 ? d.getFullYear() + 1 : d.getFullYear(); }
export const SALE_YEAR = upcomingSaleYear();

export type LineupRow = { animal_id: string; in_sale: boolean; lot_number: number | null; candidate: boolean };
export type Lineup = Map<string, LineupRow>;

const key = (year: number) => `saleLineup:${year}`;
async function fetchLineup(year: number): Promise<Lineup> {
  const { data, error } = await supabase().rpc("sale_lineup", { p_year: year });
  if (error) throw error;
  return new Map(((data ?? []) as LineupRow[]).map((r) => [r.animal_id, r]));
}
export const saleLineup = (year = SALE_YEAR, force = false) => load<Lineup>(key(year), () => fetchLineup(year), force);
export const cachedLineup = (year = SALE_YEAR) => peek<Lineup>(key(year));

/** In-sale bulls in lot order (bulls with no lot yet come last). */
export function lotOrder(l: Lineup): string[] {
  return [...l.values()].filter((r) => r.in_sale)
    .sort((a, b) => (a.lot_number ?? 1e9) - (b.lot_number ?? 1e9))
    .map((r) => r.animal_id);
}

async function saveOrder(ids: string[], year: number) {
  const { error } = await supabase().rpc("set_sale_order", { p_year: year, p_ids: ids });
  if (error) throw error;
}
const refresh = (year: number) => { invalidate(key(year)); return saleLineup(year, true); };

/** Put one bull at lot n; everyone from n on moves down one. Marks him In if he was Out. */
export async function moveToLot(animalId: string, lot: number, year = SALE_YEAR) {
  const l = await saleLineup(year);
  const order = lotOrder(l).filter((id) => l.get(id)?.lot_number != null && id !== animalId);
  const at = Math.max(0, Math.min(order.length, Math.round(lot) - 1));
  order.splice(at, 0, animalId);
  await saveOrder(order, year);
  return refresh(year);
}

/** Save a full new order (from dragging on the Sale Order page). */
export async function setOrder(ids: string[], year = SALE_YEAR) { await saveOrder(ids, year); return refresh(year); }

/** Mark a bull In or Out. Out takes him off the lot list and closes the gap; In adds him at the end. */
export async function setInSale(animalId: string, inSale: boolean, year = SALE_YEAR) {
  const l = await saleLineup(year);
  const numbered = lotOrder(l).filter((id) => l.get(id)?.lot_number != null && id !== animalId);
  const { data: me } = await supabase().auth.getUser();
  const { error } = await supabase().from("sale_entries").upsert({ sale_year: year, animal_id: animalId, in_sale: inSale, lot_number: null, updated_at: new Date().toISOString(), updated_by: me.user?.email ?? null });
  if (error) throw error;
  const hadLots = numbered.length > 0;
  if (hadLots) await saveOrder(inSale ? [...numbered, animalId] : numbered, year);
  return refresh(year);
}

/** Mark several bulls In or Out at once (Herd tab bulk edit). Same rules as setInSale, one save. */
export async function setManyInSale(animalIds: string[], inSale: boolean, year = SALE_YEAR) {
  if (!animalIds.length) return saleLineup(year);
  const l = await saleLineup(year);
  const moving = new Set(animalIds);
  const all = lotOrder(l).filter((id) => l.get(id)?.lot_number != null);
  const numbered = inSale ? all : all.filter((id) => !moving.has(id));
  const { data: me } = await supabase().auth.getUser();
  const at = new Date().toISOString();
  const { error } = await supabase().from("sale_entries").upsert(animalIds.map((id) => ({ sale_year: year, animal_id: id, in_sale: inSale, lot_number: null, updated_at: at, updated_by: me.user?.email ?? null })));
  if (error) throw error;
  if (all.length) await saveOrder(inSale ? [...numbered, ...animalIds.filter((id) => !numbered.includes(id))] : numbered, year);
  return refresh(year);
}

/* ---------- Suggested order ---------- */

export const isSim = (a: { association?: string | null; breed?: string | null }) => a.association === "ASA" || /sim/i.test(a.breed ?? "");
export const breedLabel = (a: { association?: string | null; breed?: string | null }) => (isSim(a) ? "SimAngus" : "Angus");

/** Rough sale-price estimate from the "What Buyers Pay For" model (adjusted weaning weight, YW, CED, Marb, Docility, fall-born). */
export function estPrice(a: { eval?: Eval | null; birth_date?: string | null }) {
  const c = PD.calc;
  const v: Record<string, number | undefined> = {
    AdjWW: Number(a.eval?.perf?.["WN Adj WT"]) || undefined,
    YW: a.eval?.epd?.YW, CED: a.eval?.epd?.CED, Marb: a.eval?.epd?.Marb, Doc: a.eval?.epd?.Doc,
  };
  let lp = 0;
  for (const k of Object.keys(c.mean) as (keyof typeof c.mean)[]) { const x = v[k]; if (x != null && Number.isFinite(Number(x))) lp += c.coef[k] * (Number(x) - c.mean[k]); }
  const m = a.birth_date ? Number(a.birth_date.slice(5, 7)) : 0;
  if (m >= 8) lp += c.coef.fall;
  return c.base * Math.exp(lp);
}

/** Best bulls first within each breed, with the breeds dealt out in alternating chunks (sized to their share)
    so the sale doesn't run all one breed and then all the other. */
export function suggestOrder<T extends { id: string; association?: string | null; breed?: string | null; eval?: Eval | null; birth_date?: string | null }>(
  bulls: T[], chunk = { angus: 0, sim: 0 },
) {
  const byPrice = (x: T[]) => [...x].sort((a, b) => estPrice(b) - estPrice(a));
  const ang = byPrice(bulls.filter((b) => !isSim(b))), sim = byPrice(bulls.filter(isSim));
  if (!sim.length || !ang.length) return [...ang, ...sim].map((b) => b.id);
  const simChunk = chunk.sim || 6;
  const angChunk = chunk.angus || Math.max(simChunk, Math.round(simChunk * ang.length / sim.length));
  const out: string[] = [];
  let i = 0, j = 0;
  while (i < ang.length || j < sim.length) {
    out.push(...ang.slice(i, i + angChunk).map((b) => b.id)); i += angChunk;
    out.push(...sim.slice(j, j + simChunk).map((b) => b.id)); j += simChunk;
  }
  return out;
}
