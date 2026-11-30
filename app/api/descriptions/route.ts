import { generateText, Output } from "ai";
import { z } from "zod";
import { serverSupabase } from "@/lib/supabase/server";
import { ANGLES, DESCRIPTION_MODEL, gatherFacts, lengthStats, pickExamples } from "@/lib/server/descriptions";

export const maxDuration = 120;

export async function POST(req: Request) {
  try { return await handle(req); }
  catch (e: unknown) {
    const m = e instanceof Error ? e.message : String(e);
    if (/credits|free tier|no_providers|RestrictedModels/i.test(m))
      return Response.json({ error: "AI drafting isn't switched on yet: the app's AI account needs credits added. Jake can do this in Vercel under AI Gateway." }, { status: 503 });
    console.error(e);
    return Response.json({ error: "The AI couldn't write drafts just now. Try again in a minute." }, { status: 500 });
  }
}

async function handle(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const body = (await req.json()) as { action: "draft" | "style"; animal_id?: string; sale_year?: number; extra?: string };

  /* ---------- Build (or rebuild) Brian's style guide from every past catalog description ---------- */
  if (body.action === "style") {
    const { data } = await sb.from("bull_descriptions").select("body,sale_year").eq("kind", "catalog").not("animal_id", "is", null).limit(2000);
    const all = (data ?? []).map((d: { body: string; sale_year: number }) => d);
    if (all.length < 10) return Response.json({ error: "Not enough past descriptions loaded yet" }, { status: 400 });
    const stats = lengthStats(all.map((d) => d.body));
    const byYear = new Map<number, string[]>();
    all.forEach((d) => (byYear.get(d.sale_year) ?? byYear.set(d.sale_year, []).get(d.sale_year)!).push(d.body));
    const sample: string[] = [];
    for (const [, list] of [...byYear.entries()].sort((a, b) => b[0] - a[0])) sample.push(...list.sort(() => Math.random() - 0.5).slice(0, 30));
    const { text } = await generateText({
      model: DESCRIPTION_MODEL,
      system: "You are an editor studying one cattleman's writing so other writers can imitate him exactly.",
      prompt: `Below are ${sample.length} sale-catalog bull descriptions written by Brian Oswald of High Point Genetics (Angus and SimAngus seedstock, Osceola, Iowa).\n` +
        `Typical length: median ${stats.median} words (middle half ${stats.p25}-${stats.p75}).\n\n` +
        `Write a practical style guide another writer could follow to sound exactly like Brian. Cover: voice and tone; how he opens; typical structure and order of points; how he talks about EPDs, $Values and breed percentiles; how he uses pedigree, dams and cow families; phenotype and temperament words he favors; recurring phrases and sentence patterns (quote short examples); what he avoids; and length. Use plain headings and short bullet points. Do not invent anything not supported by the examples.\n\n` +
        sample.map((t, i) => `--- ${i + 1} ---\n${t}`).join("\n\n"),
    });
    const { error } = await sb.from("description_style").insert({ guide: text, stats, examples_count: all.length, model: DESCRIPTION_MODEL, built_by: auth.user.email });
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ guide: text, stats });
  }

  /* ---------- Draft three options for one bull ---------- */
  if (body.action === "draft" && body.animal_id && body.sale_year) {
    const facts = await gatherFacts(sb, body.animal_id, body.sale_year);
    const { data: an } = await sb.from("animals").select("sire_id").eq("id", body.animal_id).single();
    const examples = await pickExamples(sb, facts, an?.sire_id ?? null);
    const { data: style } = await sb.from("description_style").select("guide,stats").order("created_at", { ascending: false }).limit(1).maybeSingle();
    const st = (style?.stats ?? lengthStats(examples.map((e) => e.text))) as { median: number; p25: number; p75: number };

    const schema = z.object({ options: z.array(z.object({ angle: z.string(), text: z.string(), check: z.array(z.string()).describe("Claims Brian should double-check before printing") })).length(3) });
    const { output } = await generateText({
      model: DESCRIPTION_MODEL,
      output: Output.object({ schema }),
      system:
        "You draft sale-catalog descriptions for High Point Genetics bulls in Brian Oswald's own voice. Brian will choose one and edit it.\n" +
        "Rules:\n- Sound like Brian: match the style guide and the example descriptions in word choice, rhythm, structure and length.\n" +
        "- Use ONLY the facts provided. Never invent EPDs, percentiles, prices, awards, buyers, or phenotype/disposition claims. Phenotype, structure, foot, disposition or eye-appeal comments may only come from Brian's notes.\n" +
        "- brians_notes is a list of dated notes Brian added about this bull. Treat them as true and use what fits. They may also give direction for the writing (e.g. 'keep it shorter', 'lead with his dam'): follow it. If two notes disagree, the most recent date wins.\n" +
        "- Percentiles: 'top 1%' means percentile rank 1. Only cite ranks given in breed_standing_highlights.\n" +
        "- Since 2026 Brian opens with a usage line: 'Recommended for use on heifers.' / 'Recommended for use on cows.' / 'A Crossover bull recommended for use on large-frame heifers or cows.' Base it on usage_suggested_by_calving_ease unless Brian's notes say otherwise.\n" +
        "- He often closes with turnout age ('This bull will be 20 months old at spring turnout.') when age_at_spring_turnout_months is 18 or more, and with the Sim/Angus fraction for SimAngus bulls only if the fraction is given in the facts or notes.\n" +
        "- Dam statistics (nursing/weaning ratio, calving interval, Pathfinder) come from dam_stats_from_aaa; quote them only if present.\n" +
        "- Brian often tells the cow-family story (dam, granddam, great-granddam: their age, longevity, and notable sons sold in past sales, by lot). Use cow_family for this, citing only what is listed.\n" +
        `- Length: about ${st.median} words (Brian's middle half runs ${st.p25}-${st.p75}).\n` +
        "- Write three genuinely different options, one per angle requested. Don't reuse the same opening.\n" +
        "- Layout (Brian's current sale-book format since 2026): one point per line, printed as bullet points. The usage line is the first line; then each idea gets its own line of one to three sentences (usually 3-5 lines in all). Separate lines with a single line break, no blank lines, and don't type bullet characters, dashes or numbers at the start of lines.\n" +
        "- In 'check', list any statement Brian should verify (e.g., something inferred from data) — or leave it empty.",
      prompt:
        (style?.guide ? `BRIAN'S STYLE GUIDE\n${style.guide}\n\n` : "") +
        `EXAMPLES OF BRIAN'S PAST DESCRIPTIONS\n${examples.map((e, i) => `--- Example ${i + 1} (${e.year}${e.name ? `, ${e.name}` : ""}) ---\n${e.text}`).join("\n\n")}\n\n` +
        `ANGLES (one option each, in this order)\n${ANGLES.map((a, i) => `${i + 1}. ${a.label}: ${a.brief}`).join("\n")}\n\n` +
        `FACTS ABOUT THIS BULL (${body.sale_year} sale)\n${JSON.stringify(facts, null, 1)}` +
        (body.extra ? `\n\nEXTRA DIRECTION FROM BRIAN FOR THIS ROUND\n${body.extra}` : ""),
    });
    await sb.from("bull_descriptions").delete().eq("animal_id", body.animal_id).eq("sale_year", body.sale_year).eq("kind", "ai_option");
    const rows = output.options.map((o, i) => ({ animal_id: body.animal_id, sale_year: body.sale_year, lot_number: facts.lot, kind: "ai_option", option_no: i + 1, angle: ANGLES[i]?.label ?? o.angle, body: asLines(o.text), facts: { ...facts, check: o.check }, model: DESCRIPTION_MODEL, created_by: auth.user!.email }));
    const { data: saved, error } = await sb.from("bull_descriptions").insert(rows).select("*");
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ options: saved, facts, examples_used: examples.length });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}

// One point per line, matching Brian's sale book copy: drop blank lines and any bullet marks the AI added.
function asLines(t: string) {
  return t.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[•\-*·]|\d+[.)])\s+/, "").trim()).filter(Boolean).join("\n");
}
