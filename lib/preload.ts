"use client";
import { supabase } from "@/lib/supabase/client";
import { load, peek } from "@/lib/cache";
import { breedRef, loadAll } from "@/lib/animals";
import { loadBreedRefs, loadHerd, type HA } from "@/lib/analytics";

/* The data behind each tab, loaded through the shared cache (lib/cache.ts).
   Pages read the saved copy first so they open instantly; `force` reloads after an edit. */

export const herdAnalytics = (force = false) => load<HA[]>("herdAnalytics", loadHerd, force);
export const breedRefs = (force = false) => load("breedRefs", loadBreedRefs, force);

export const geneticsData = <A, S, C>(force = false) => load("genetics", async () => {
  const [animals, sales, refBulls, refDams, cust] = await Promise.all([loadAll<A>("v_animal_latest"), loadAll<S>("v_animal_sales"), breedRef("non_parent_bulls"), breedRef("current_dams"),
    loadAll<C>("v_customer_summary", "person_id,first_name,last_name,last_year,head,phone,city,state")]);
  return { animals, sales, refBulls, refDams, cust };
}, force);

export const unpaidInvoices = <T,>(force = false) => load<T[]>("unpaidInvoices", async () => {
  const { data } = await supabase().from("invoices").select("id,bill_to_name,amount_due,total,person_id,sale_events(year),bidders(number)").gt("amount_due", 0.5).neq("status", "void").order("amount_due", { ascending: false });
  return (data ?? []) as T[];
}, force);

/** Sale years for Sales history, plus which one to open on (the latest with results). */
export const historyIndex = (force = false) => load("historyIndex", async () => {
  const sb = supabase();
  const { data } = await sb.from("sale_events").select("year").eq("kind", "auction").order("year", { ascending: false });
  const years = (data ?? []).map((d: { year: number }) => d.year);
  const { data: last } = await sb.from("v_purchases").select("year").order("year", { ascending: false }).limit(1);
  return { years, latest: (last?.[0]?.year as number | undefined) ?? years[0] ?? null };
}, force);

export const historyYear = <R, N>(year: number, force = false) => load(`history:${year}`, async () => {
  const sb = supabase();
  const { data: evs } = await sb.from("sale_events").select("id").eq("year", year);
  const ids = (evs ?? []).map((e: { id: string }) => e.id);
  const { data } = await sb.from("sales").select("id,price,channel,description,rights,notes,interest_label,lots(lot_number,lot_code,lot_key,breed,consignor,sale_order,animals(id,name,tattoo,reg_no,association)),sale_events(year,kind),sale_buyers(share_pct,people(id,first_name,last_name),ranches(name))").in("sale_event_id", ids);
  const { data: ns } = await sb.from("lots").select("lot_number,pass_bid,notes").in("sale_event_id", ids).eq("outcome", "no_sale");
  return { rows: (data ?? []) as unknown as R[], noSale: (ns ?? []) as N[] };
}, force);

export const creditsList = <T,>(show: "open" | "all", force = false) => load<T[]>(`credits:${show}`, async () => {
  let q = supabase().from("credits").select("id,amount,reason,related_lot,status,name_on_record,notes,people(id,first_name,last_name)").order("created_at", { ascending: false });
  if (show === "open") q = q.eq("status", "open");
  return ((await q).data ?? []) as T[];
}, force);

export const saleEvents = <T,>(force = false) => load<T[]>("saleEvents", async () => {
  const { data } = await supabase().from("sale_events").select("*").eq("kind", "auction").order("year", { ascending: false });
  return (data ?? []) as T[];
}, force);

export const descriptionsYear = <D, S>(year: number, force = false) => load(`descriptions:${year}`, async () => {
  const sb = supabase();
  const [{ data }, { data: cl }, { data: st }, { count }] = await Promise.all([
    sb.from("bull_descriptions").select("id,animal_id,sale_year,lot_number,kind,option_no,angle,body,facts,created_at").eq("sale_year", year).in("kind", ["ai_option", "final"]),
    sb.from("catalog_lots").select("animal_id,lot_number").eq("sale_year", year).not("animal_id", "is", null),
    sb.from("description_style").select("guide,stats,created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("bull_descriptions").select("id", { count: "exact", head: true }).eq("kind", "catalog"),
  ]);
  return { descs: (data ?? []) as D[], catalog: (cl ?? []) as { animal_id: string; lot_number: string }[], style: st as S | null, corpus: count ?? 0 };
}, force);

export { peek };

/** Warm the cache right after the app opens, so the heavier tabs are ready before they're clicked. */
export async function preloadAll() {
  const quiet = (p: Promise<unknown>) => p.catch(() => {});
  quiet(herdAnalytics()); quiet(breedRefs()); quiet(unpaidInvoices()); quiet(saleEvents()); quiet(creditsList("open"));
  quiet(historyIndex().then((h) => h.latest ? historyYear(h.latest) : null));
  quiet(geneticsData());
}
