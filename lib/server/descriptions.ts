import type { SupabaseClient } from "@supabase/supabase-js";
import { TRAIT } from "@/lib/traits";

export const DESCRIPTION_MODEL = "anthropic/claude-sonnet-5.5";

export const ANGLES = [
  { key: "pedigree", label: "Pedigree & cow family", brief: "Lead with who he is: sire, dam and the cow family behind him, then his standout numbers." },
  { key: "numbers", label: "Numbers & performance", brief: "Lead with his strongest EPDs, $Values and actual performance, then pedigree." },
  { key: "fit", label: "Fit for the buyer", brief: "Lead with the kind of cattleman and cow herd he suits (heifer bull, terminal, maternal, growth), using Brian's notes and the numbers to back it up." },
] as const;

type Eval = { epd?: Record<string, number>; pct?: Record<string, number>; acc?: Record<string, number>; perf?: Record<string, number | string> };
type Animal = { id: string; name: string | null; tattoo: string | null; reg_no: string | null; association: string | null; breed: string | null; birth_date: string | null;
  sire_id: string | null; dam_id: string | null; sire_label: string | null; dam_label: string | null; sire_name: string | null; dam_name: string | null; eval: Eval | null };

const word = (n: number) => (n <= 1 ? "1%" : `${n}%`);

/** Everything the writer is allowed to say about this bull, assembled from HPG's own records. */
export async function gatherFacts(sb: SupabaseClient, animalId: string, saleYear: number) {
  const { data: a } = await sb.from("v_animal_latest").select("id,name,tattoo,reg_no,association,breed,birth_date,sire_id,dam_id,sire_label,dam_label,sire_name,dam_name,eval").eq("id", animalId).single<Animal>();
  if (!a) throw new Error("Animal not found");
  const ev = a.eval ?? {};
  const pct = ev.pct ?? {};
  const highlights = Object.entries(pct).filter(([, r]) => Number(r) <= 25).sort((x, y) => Number(x[1]) - Number(y[1]))
    .map(([k, r]) => `${k} (${TRAIT[k]?.label ?? k}): top ${word(Number(r))} of the breed`);
  const epds = Object.fromEntries(Object.entries(ev.epd ?? {}).map(([k, v]) => [k, v]));
  const perf = ev.perf ?? {};

  // dam & maternal grandsire
  let dam: { name: string | null; birth_date: string | null; sire_label: string | null } | null = null;
  let damRecord: string | null = null;
  if (a.dam_id) {
    const { data: d } = await sb.from("v_animal_latest").select("name,birth_date,sire_label").eq("id", a.dam_id).maybeSingle();
    dam = d;
    const { data: kids } = await sb.from("v_animal_latest").select("id,eval,birth_date").eq("dam_id", a.dam_id);
    const ratios = (kids ?? []).map((k: { eval: Eval | null }) => Number(k.eval?.perf?.["WN Ratio"])).filter((v) => Number.isFinite(v) && v > 0);
    if ((kids ?? []).length > 1) damRecord = `${(kids ?? []).length} registered calves${ratios.length >= 2 ? `, average weaning ratio ${Math.round(ratios.reduce((s, v) => s + v, 0) / ratios.length)}` : ""}`;
  }
  // how this sire's sons have sold at HPG
  let sireSales: string | null = null;
  if (a.sire_id) {
    const { data: s } = await sb.from("v_animal_sales").select("price,year").eq("sire_id", a.sire_id).eq("channel", "auction");
    if (s && s.length >= 2) sireSales = `${s.length} of his sons have sold at HPG sales (avg $${Math.round(s.reduce((t: number, x: { price: number }) => t + Number(x.price), 0) / s.length).toLocaleString()})`;
  }
  // Brian's own write-up of the sire (reference lots in past sale books)
  let sireWriteup: string | null = null;
  const { data: sireRow } = a.sire_id ? await sb.from("animals").select("reg_no").eq("id", a.sire_id).maybeSingle() : { data: null };
  if (sireRow?.reg_no) {
    const { data: sw } = await sb.from("bull_descriptions").select("body,sale_year").eq("kind", "catalog").eq("source", `reg:${sireRow.reg_no}`).order("sale_year", { ascending: false }).limit(1);
    sireWriteup = sw?.[0]?.body ?? null;
  }
  // the cow family: dam, granddam, great-granddam — age, calves, and sons sold at HPG (Brian leans on this heavily)
  const cowFamily: Record<string, unknown>[] = [];
  let cur = a.dam_id; const gens = ["dam", "granddam", "great-granddam"];
  for (let g = 0; g < 3 && cur; g++) {
    const { data: cow } = await sb.from("v_animal_latest").select("id,name,tattoo,birth_date,dam_id,sire_label").eq("id", cur).maybeSingle();
    if (!cow) break;
    const { data: kids } = await sb.from("animals").select("id").eq("dam_id", cow.id);
    const kidIds = (kids ?? []).map((k: { id: string }) => k.id).filter((k: string) => k !== animalId);
    const { data: sold } = kidIds.length ? await sb.from("v_animal_sales").select("name,year,lot_code,price,sire_name").in("animal_id", kidIds).eq("channel", "auction").order("year", { ascending: false }) : { data: [] };
    const age = cow.birth_date ? saleYear - Number(cow.birth_date.slice(0, 4)) : null;
    cowFamily.push({ generation: gens[g], name: cow.name, tattoo: cow.tattoo, sired_by: cow.sire_label, age_at_this_sale: age,
      registered_calves: (kids ?? []).length, sons_sold_at_hpg: (sold ?? []).slice(0, 4).map((x: { name: string | null; year: number; lot_code: string | null; price: number; sire_name: string | null }) => `${x.year} lot ${x.lot_code ?? "?"} ${x.name ?? ""} (by ${x.sire_name ?? "?"}) sold $${Math.round(Number(x.price)).toLocaleString()}`) });
    cur = cow.dam_id;
  }
  // AAA's own dam statistics carried on this bull's record (calving interval, nursing/weaning ratio, Pathfinder)
  const { data: prof } = await sb.from("animals").select("aaa_profile").eq("id", animalId).maybeSingle();
  const p = (prof?.aaa_profile ?? {}) as Record<string, string>;
  const pick = (k: string) => (p[k] && String(p[k]).trim() ? String(p[k]).trim() : null);
  const damStats = {
    calving_interval_days: pick("Dam Calving Interval"), weaning_ratio_avg: pick("Dam Wean Avg Ratio"), calves_weaned: pick("Dam Wean Calves"),
    yearling_ratio_avg: pick("Dam Year Avg Ratio"), pathfinder: pick("Dam Pathfinder"), ultrasound_imf_ratio: pick("Dam Uimf Avg Ratio"), ribeye_ratio: pick("Dam Urib Avg Ratio"),
  };
  // age at spring turnout (May 1 of the sale year) and the usage his calving-ease numbers point to
  const turnoutMonths = a.birth_date ? Math.round((new Date(`${saleYear}-05-01`).getTime() - new Date(a.birth_date).getTime()) / (30.44 * 86400000)) : null;
  const ced = Number(pct.CED), bw = Number(pct.BW);
  const usageHint = Number.isFinite(ced) ? (ced <= 25 && (!Number.isFinite(bw) || bw <= 35) ? "heifers" : ced <= 50 ? "crossover (large-frame heifers, then cows)" : "cows") : null;
  // Brian's notes on this animal: every note card on his record (oldest first), plus any older per-sale note.
  const { data: cards } = await sb.from("activities").select("details,occurred_at,updated_at").eq("animal_id", animalId).eq("kind", "note").order("occurred_at", { ascending: true });
  const { data: note } = await sb.from("description_notes").select("notes").eq("animal_id", animalId).eq("sale_year", saleYear).maybeSingle();
  const brianNotes = [
    ...((cards ?? []) as { details: string | null; occurred_at: string; updated_at: string | null }[]).filter((c) => c.details?.trim())
      .map((c) => `(${(c.updated_at ?? c.occurred_at).slice(0, 10)}) ${c.details!.trim()}`),
    ...(note?.notes?.trim() ? [note.notes.trim()] : []),
  ];
  const { data: lot } = await sb.from("catalog_lots").select("lot_number").eq("animal_id", animalId).eq("sale_year", saleYear).maybeSingle();

  return {
    lot: lot?.lot_number ?? null,
    name: a.name, tattoo: a.tattoo, registration: `${a.association ?? ""} ${a.reg_no ?? ""}`.trim(), breed: a.breed ?? (a.association === "ASA" ? "SimAngus" : "Angus"),
    birth_date: a.birth_date, sire: a.sire_label ?? a.sire_name, dam: a.dam_label ?? a.dam_name, maternal_grandsire: dam?.sire_label ?? null,
    dam_production: damRecord, dam_stats_from_aaa: damStats, cow_family: cowFamily, age_at_spring_turnout_months: turnoutMonths, usage_suggested_by_calving_ease: usageHint, sire_sons_at_hpg: sireSales, brian_on_the_sire: sireWriteup,
    breed_standing_highlights: highlights, epds, performance: perf, genomic: perf["Genomic Type"] ?? null,
    brians_notes: brianNotes.length ? brianNotes : null,
  };
}

/** Brian's past descriptions to imitate: same sire first, then same breed, then a spread of years. */
export async function pickExamples(sb: SupabaseClient, facts: Awaited<ReturnType<typeof gatherFacts>>, sireId: string | null, n = 12) {
  const out: { year: number; name: string | null; text: string }[] = [];
  const seen = new Set<string>();
  const add = (rows: { sale_year: number; body: string; catalog_lots: { name: string | null } | null }[] | null) => {
    for (const r of rows ?? []) { if (out.length >= n || seen.has(r.body)) continue; seen.add(r.body); out.push({ year: r.sale_year, name: r.catalog_lots?.name ?? null, text: r.body }); }
  };
  if (sireId) {
    const { data: sons } = await sb.from("animals").select("id").eq("sire_id", sireId).limit(200);
    const ids = (sons ?? []).map((s: { id: string }) => s.id);
    if (ids.length) add((await sb.from("bull_descriptions").select("sale_year,body,catalog_lots(name)").eq("kind", "catalog").in("animal_id", ids).order("sale_year", { ascending: false }).limit(4)).data as never);
  }
  add((await sb.from("bull_descriptions").select("sale_year,body,catalog_lots!inner(name,breed)").eq("kind", "catalog").eq("catalog_lots.breed", facts.breed).not("animal_id", "is", null).order("sale_year", { ascending: false }).limit(40)).data as never);
  return out.sort(() => Math.random() - 0.5).slice(0, n);
}

export function lengthStats(texts: string[]) {
  const w = texts.map((t) => t.trim().split(/\s+/).length).sort((a, b) => a - b);
  const q = (p: number) => w[Math.floor((w.length - 1) * p)] ?? 0;
  return { n: w.length, median: q(0.5), p25: q(0.25), p75: q(0.75) };
}
