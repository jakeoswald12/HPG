"use client";
import { supabase } from "@/lib/supabase/client";
import type { Eval } from "@/lib/traits";

export type AnimalRow = {
  id: string; reg_no: string | null; name: string | null; tattoo: string | null; sex: string | null; birth_date: string | null;
  breed: string | null; association: string | null; sire_id: string | null; dam_id: string | null; sire_name: string | null; dam_name: string | null;
  sire_label: string | null; dam_label: string | null; owner: string | null; status: string | null; notes: string | null; eval: Eval | null; eval_as_of: string | null;
};

export async function loadAll<T>(table: string, select = "*", filter?: (q: ReturnType<ReturnType<typeof supabase>["from"]>["select"]) => unknown): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase().from(table).select(select).range(from, from + 999);
    if (filter) q = filter(q as never) as typeof q;
    const { data } = await q;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function breedRef(category = "non_parent_bulls"): Promise<Record<string, number>> {
  const { data } = await supabase().from("breed_reference").select("data,as_of").eq("association", "AAA").eq("category", category).order("as_of", { ascending: false }).limit(1);
  return (data?.[0]?.data ?? {}) as Record<string, number>;
}

/* ---------- Herd list cache: instant Herd tab ----------
   Loaded once in the background when the app opens, kept in memory, and saved on the device
   so even a fresh app launch shows the herd immediately (then refreshes quietly). */
export type HerdRow = Pick<AnimalRow, "id" | "reg_no" | "name" | "tattoo" | "sex" | "birth_date" | "status" | "sire_name" | "sire_label" | "eval" | "dam_id"> & { current?: boolean; pasture_id?: string | null };
const HERD_KEY = "hpg_herd_v3";
let herdMem: HerdRow[] | null = null;
let herdLoading: Promise<HerdRow[]> | null = null;
const herdListeners = new Set<(rows: HerdRow[]) => void>();

export function cachedHerd(): HerdRow[] | null {
  if (herdMem) return herdMem;
  try { const s = localStorage.getItem(HERD_KEY); if (s) herdMem = JSON.parse(s) as HerdRow[]; } catch { /* storage unavailable */ }
  return herdMem;
}
/** `force` skips the one-minute reuse window (after an edit). */
export function refreshHerd(force = false): Promise<HerdRow[]> {
  if (herdLoading && !force) return herdLoading;
  herdLoading = (async () => {
    const { data, error } = await supabase().rpc("herd_list");
    if (error || !Array.isArray(data)) return herdMem ?? [];
    herdMem = data as HerdRow[];
    try { localStorage.setItem(HERD_KEY, JSON.stringify(herdMem)); } catch { /* too big or unavailable: memory only */ }
    herdListeners.forEach((f) => f(herdMem!));
    return herdMem;
  })().finally(() => { setTimeout(() => { herdLoading = null; }, 60_000); });
  return herdLoading;
}
export function onHerd(f: (rows: HerdRow[]) => void) { herdListeners.add(f); return () => { herdListeners.delete(f); }; }
