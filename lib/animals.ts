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
