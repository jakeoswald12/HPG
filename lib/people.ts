"use client";
import { supabase } from "@/lib/supabase/client";

/* Everyone in the system, for the People table. Loaded quietly in the background when the app opens
   (like the herd), kept in memory and in this browser tab's session storage so the table shows instantly.
   Session storage clears when the tab closes, so contact details don't linger on a shared computer. */

export type PersonRow = {
  person_id: string; first_name: string; last_name: string; first_year: number | null; last_year: number | null;
  head: number; total_spent: number; years_bought: number; city: string | null; state: string | null; phone: string | null; email: string | null;
  statuses: string[] | null; closed_reason: string | null;
  auto_status: string | null; attended_sale: boolean; catalog_request: boolean;
  ranch?: string;
};

const KEY = "hpg_people_v3";
let mem: PersonRow[] | null = null;
let loading: Promise<PersonRow[]> | null = null;
const listeners = new Set<(rows: PersonRow[]) => void>();

export function cachedPeople(): PersonRow[] | null {
  if (mem) return mem;
  try { const s = sessionStorage.getItem(KEY); if (s) mem = JSON.parse(s) as PersonRow[]; } catch { /* storage unavailable */ }
  return mem;
}

export function refreshPeople(): Promise<PersonRow[]> {
  if (loading) return loading;
  loading = (async () => {
    const sb = supabase();
    const all: PersonRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("v_customer_summary").select("*").range(from, from + 999);
      if (error) return mem ?? [];
      all.push(...((data ?? []) as PersonRow[])); if (!data || data.length < 1000) break;
    }
    const ranch = new Map<string, string[]>();
    for (let from = 0; ; from += 1000) {
      const { data } = await sb.from("person_ranch").select("person_id,ranches(name)").range(from, from + 999);
      for (const r of (data ?? []) as unknown as { person_id: string; ranches: { name: string } | null }[]) {
        if (r.ranches?.name) ranch.set(r.person_id, [...(ranch.get(r.person_id) ?? []), r.ranches.name]);
      }
      if (!data || data.length < 1000) break;
    }
    publish(all.map((p) => ({ ...p, ranch: ranch.get(p.person_id)?.join(", ") })));
    return mem!;
  })().finally(() => { setTimeout(() => { loading = null; }, 60_000); });
  return loading;
}

export function onPeople(f: (rows: PersonRow[]) => void) { listeners.add(f); return () => { listeners.delete(f); }; }

function publish(next: PersonRow[]) {
  mem = next;
  try { sessionStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* memory only */ }
  listeners.forEach((f) => f(mem!));
}

/** Change one person's hand-picked status (People table dropdown, funnel drag). Updates the screen at once,
    then saves; puts it back if the save fails. */
export async function setPersonStatuses(personId: string, statuses: string[]): Promise<void> {
  const before = mem?.find((p) => p.person_id === personId);
  const patch = { statuses, ...(statuses.includes("closed") ? {} : { closed_reason: null }) };
  if (mem) publish(mem.map((p) => p.person_id === personId ? { ...p, ...patch } : p));
  const { error } = await supabase().from("people").update(patch).eq("id", personId);
  if (error) {
    if (mem && before) publish(mem.map((p) => p.person_id === personId ? before : p));
    throw new Error(error.message);
  }
}
