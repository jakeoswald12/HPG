import { tool } from "ai";
import { z } from "zod";
import type { serverSupabase } from "@/lib/supabase/server";
import { voiceTools, type Change } from "@/lib/server/voiceActions";
import { breedingTools, type RecordsBlock } from "@/lib/server/voiceBreeding";

/* Everything the Voice assistant can look up or change, shared by the typed/tap-to-talk answers
   (/api/assistant) and the live conversation (/api/voice/tool, called by the ElevenLabs agent). */

type SB = Awaited<ReturnType<typeof serverSupabase>>;
export type Card = { kind: "person" | "lot" | "invoice" | "page"; href: string; title: string; subtitle?: string };
export type Choice = { label: string; detail?: string; reply: string; href?: string };
export type Block =
  | { type: "table"; title: string; columns: { key: string; label: string; align?: "left" | "right"; format?: "money" | "number" | "text" }[]; rows: Record<string, string | number | null>[] }
  | { type: "chart"; title: string; kind: "bar" | "line"; unit?: "money" | "number"; series: { label: string; points: { x: string; y: number }[] }[] }
  | { type: "choices"; question: string; options: Choice[] }
  | RecordsBlock;
export type RecordsUpdate = { batch_id: string; state: "approved" | "discarded" };

export function buildAssistant(sb: SB, email: string, question: () => string) {
  const cards: Card[] = [];
  const blocks: Block[] = [];
  const changes: Change[] = [];
  const gaps: string[] = [];
  const calls: { tool: string; input: unknown; ms: number; error?: string }[] = [];
  const recordsUpdates: RecordsUpdate[] = [];
  const animalCard = (a: { id: string; name: string | null; reg_no?: string | null; tattoo?: string | null }) => { if (!cards.find((c) => c.href === `/animals/${a.id}`)) cards.push({ kind: "lot", href: `/animals/${a.id}`, title: a.name ?? a.reg_no ?? "Animal", subtitle: a.tattoo ? `Tattoo ${a.tattoo}` : undefined }); };
  const addPeople = (rows: { person_id?: string; id?: string; first_name: string; last_name: string; city?: string | null; state?: string | null }[]) =>
    rows.slice(0, 8).forEach((r) => {
      const id = r.person_id ?? r.id;
      if (id && !cards.find((c) => c.href === `/people/${id}`)) cards.push({ kind: "person", href: `/people/${id}`, title: `${r.first_name} ${r.last_name}`, subtitle: [r.city, r.state].filter(Boolean).join(", ") });
    });

  const tools = {
    find_people: tool({
      description: "Find people by name, ranch name, town or phone digits. Returns id, name, town, totals bought.",
      inputSchema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        const parts = query.trim().split(/\s+/);
        let q = sb.from("v_customer_summary").select("*").limit(15);
        q = parts.length > 1 ? q.ilike("first_name", `${parts[0]}%`).ilike("last_name", `${parts.slice(1).join(" ")}%`) : q.or(`last_name.ilike.${parts[0]}%,first_name.ilike.${parts[0]}%,city.ilike.${parts[0]}%`);
        const { data } = await q;
        let rows = data ?? [];
        if (!rows.length) {
          const { data: r } = await sb.from("ranches").select("name,person_ranch(person_id)").ilike("name", `%${query}%`).limit(5);
          const ids = (r ?? []).flatMap((x: { person_ranch: { person_id: string }[] }) => x.person_ranch.map((p) => p.person_id));
          if (ids.length) rows = (await sb.from("v_customer_summary").select("*").in("person_id", ids)).data ?? [];
        }
        addPeople(rows);
        return rows;
      },
    }),
    person_details: tool({
      description: "Everything about one person: contact info, every purchase (year, lot, price), invoices with balance due, credits, notes.",
      inputSchema: z.object({ person_id: z.string() }),
      execute: async ({ person_id }) => {
        const [p, pu, inv, cr, act] = await Promise.all([
          sb.from("people").select("first_name,last_name,notes,contact_points(kind,value,label),addresses(line1,city,state,zip,is_primary),person_ranch(ranches(name))").eq("id", person_id).single(),
          sb.from("v_purchases").select("year,channel,lot_number,breed,amount,share_pct,interest_label").eq("person_id", person_id).order("year"),
          sb.from("invoices").select("total,amount_paid,amount_due,status,sale_events(year)").eq("person_id", person_id),
          sb.from("credits").select("amount,reason,status").eq("person_id", person_id),
          sb.from("activities").select("kind,details,occurred_at").eq("person_id", person_id).order("occurred_at", { ascending: false }).limit(20),
        ]);
        if (p.data) addPeople([{ id: person_id, first_name: p.data.first_name, last_name: p.data.last_name }]);
        return { person: p.data, purchases: pu.data, invoices: inv.data, credits: cr.data, history: act.data };
      },
    }),
    customers_report: tool({
      description: "List customers with purchase totals. Filter by last purchase year range, minimum number of different sales bought at, minimum head, state. Sort by total spent, head, or last year.",
      inputSchema: z.object({
        last_year_min: z.number().optional(), last_year_max: z.number().optional(), min_years_bought: z.number().optional(),
        min_head: z.number().optional(), state: z.string().optional(), sort: z.enum(["total_spent", "head", "last_year"]).optional(), limit: z.number().optional(),
      }),
      execute: async (a) => {
        let q = sb.from("v_customer_summary").select("*").gt("head", 0);
        if (a.last_year_min) q = q.gte("last_year", a.last_year_min);
        if (a.last_year_max) q = q.lte("last_year", a.last_year_max);
        if (a.min_years_bought) q = q.gte("years_bought", a.min_years_bought);
        if (a.min_head) q = q.gte("head", a.min_head);
        if (a.state) q = q.eq("state", a.state.toUpperCase());
        const { data } = await q.order(a.sort ?? "total_spent", { ascending: false }).limit(Math.min(a.limit ?? 25, 100));
        addPeople(data ?? []);
        return data;
      },
    }),
    sale_results: tool({
      description: "Lots sold in a given year (auction and private treaty): lot code (e.g. 26-10 = 2026 lot 10), the bull (name, tattoo, reg #), breed, buyer, price. Optionally one breed, a minimum price, or one lot number.",
      inputSchema: z.object({ year: z.number(), breed: z.string().optional(), min_price: z.number().optional(), lot: z.string().optional() }),
      execute: async ({ year, breed, min_price, lot }) => {
        let q = sb.from("v_purchases").select("lot_code,lot_number,animal_id,animal_name,animal_tattoo,animal_reg_no,breed,amount,channel,person_id,ranch_id,interest_label").eq("year", year);
        if (lot) q = q.eq("lot_number", lot.replace(/^\d{2}-/, "").replace(/^0+/, ""));
        if (breed) q = q.ilike("breed", breed);
        if (min_price) q = q.gte("amount", min_price);
        const { data } = await q.order("amount", { ascending: false }).limit(250);
        const ids = [...new Set((data ?? []).map((d: { person_id: string | null }) => d.person_id).filter(Boolean))] as string[];
        const { data: ppl } = ids.length ? await sb.from("people").select("id,first_name,last_name").in("id", ids) : { data: [] };
        const names = new Map((ppl ?? []).map((p: { id: string; first_name: string; last_name: string }) => [p.id, `${p.first_name} ${p.last_name}`]));
        const rows = (data ?? []).map((d: { person_id: string | null; lot_number: string; breed: string; amount: number; channel: string }) => ({ ...d, buyer: d.person_id ? names.get(d.person_id) : null }));
        if (lot) (data ?? []).forEach((d: { animal_id: string | null; animal_name: string | null; lot_code: string | null }) => d.animal_id && cards.push({ kind: "lot", href: `/animals/${d.animal_id}`, title: `${d.lot_code} ${d.animal_name ?? ""}` }));
        const total = rows.reduce((a: number, r: { amount: number }) => a + Number(r.amount), 0);
        return { count: rows.length, total, average: rows.length ? total / rows.length : 0, rows };
      },
    }),
    unpaid_and_undelivered: tool({
      description: "Invoices with a balance still due, and imported delivery notes.",
      inputSchema: z.object({}),
      execute: async () => (await sb.from("invoices").select("bill_to_name,total,amount_due,notes,sale_events(year)").gt("amount_due", 0.5).neq("status", "void")).data,
    }),
    find_animals: tool({
      description: "Find bulls/cows by name, registration number, tattoo or sire name. Returns pedigree, latest EPDs and any sale (year, lot, price).",
      inputSchema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        const q = query.trim();
        const { data } = await sb.from("v_animal_latest").select("id,name,reg_no,tattoo,birth_date,sex,breed,sire_label,sire_name,dam_label,eval,eval_as_of")
          .or(`name.ilike.%${q}%,reg_no.eq.${q},tattoo.ilike.${q},sire_name.ilike.%${q}%`).limit(12);
        const ids = (data ?? []).map((a: { id: string }) => a.id);
        const { data: s } = ids.length ? await sb.from("v_animal_sales").select("animal_id,year,lot_code,lot_number,price,channel,buyers,interest_label").in("animal_id", ids) : { data: [] };
        const { data: where } = ids.length ? await sb.from("animals").select("id,pasture_id,owner,pastures(name,land_tracts(name))").in("id", ids) : { data: [] };
        type Where = { id: string; pasture_id: string | null; owner: string | null; pastures: { name: string; land_tracts: { name: string } | null } | null };
        const wm = new Map(((where ?? []) as unknown as Where[]).map((w) =>
          [w.id, { pasture_id: w.pasture_id, pasture: w.pastures ? [w.pastures.land_tracts?.name, w.pastures.name].filter(Boolean).join(" · ") : null, owner: w.owner }]));
        (data ?? []).slice(0, 6).forEach((a: { id: string; name: string | null; reg_no: string | null; tattoo: string | null }) => animalCard(a));
        return (data ?? []).map((a: { id: string; eval: { epd?: Record<string, number> } | null }) => ({ ...a, ...wm.get(a.id), eval: a.eval?.epd, sales: (s ?? []).filter((x: { animal_id: string }) => x.animal_id === a.id) }));
      },
    }),
    sire_results: tool({
      description: "How each sire's sons sold: count sold, average and top price, optionally for one sale year or one sire name.",
      inputSchema: z.object({ year: z.number().optional(), sire_name: z.string().optional() }),
      execute: async ({ year, sire_name }) => {
        let q = sb.from("v_animal_sales").select("sire_id,sire_name,price,year,channel").eq("channel", "auction");
        if (year) q = q.eq("year", year);
        if (sire_name) q = q.ilike("sire_name", `%${sire_name}%`);
        const { data } = await q.limit(2000);
        const m = new Map<string, number[]>();
        (data ?? []).forEach((r: { sire_name: string | null; price: number }) => m.set(r.sire_name ?? "unknown", [...(m.get(r.sire_name ?? "unknown") ?? []), Number(r.price)]));
        return [...m].map(([sire, ps]) => ({ sire, sold: ps.length, avg: Math.round(ps.reduce((a, b) => a + b, 0) / ps.length), top: Math.max(...ps) })).sort((a, b) => b.avg - a.avg).slice(0, 25);
      },
    }),
    herd_search: tool({
      description: "Search the herd by sex, birth year range, sire, genetics. Use for questions like 'best calving-ease bulls born in 2025', 'top 1% WW heifers', 'unsold bulls by Influence'. Traits are AAA EPD keys: CED, BW, WW, YW, Milk, Marb, RE, Doc, SC, CW, $M, $W, $F, $G, $B, $C, HP, CEM, MW, MH, DMI, RADG, Claw, Angle, Teat, UDDR. Returns each animal's key EPDs and breed percentiles (pct: 1 = top 1%), and its latest sale if any.",
      inputSchema: z.object({
        sex: z.enum(["bull", "female"]).optional(), born_from: z.number().optional(), born_to: z.number().optional(),
        include_outside_animals: z.boolean().optional().describe("true to include outside sires/dams, not just HPG-raised animals"),
        sire: z.string().optional(), filter_trait: z.string().optional(), top_pct: z.number().optional().describe("keep only animals in the top N% of the breed for filter_trait"),
        sort_trait: z.string().optional().describe("sort best-first by this EPD (BW sorts lowest first)"), unsold_only: z.boolean().optional(), limit: z.number().optional(),
      }),
      execute: async (a) => {
        const { data, error } = await sb.rpc("herd_search", {
          p_sex: a.sex ?? null, p_born_from: a.born_from ?? null, p_born_to: a.born_to ?? null, p_ours: !a.include_outside_animals,
          p_sire: a.sire ?? null, p_filter_trait: a.filter_trait ?? null, p_top_pct: a.top_pct ?? null,
          p_sort_trait: a.sort_trait ?? null, p_unsold_only: a.unsold_only ?? false, p_limit: a.limit ?? 25,
        });
        if (error) return { error: error.message };
        (data ?? []).slice(0, 6).forEach((x: { id: string; name: string | null; tattoo: string | null }) => animalCard(x));
        return data;
      },
    }),
    epd_trend: tool({
      description: "Genetic trend: average and median EPD (and average breed percentile, lower = better) by birth year, for one or more traits. Use for any question about how the herd's or the bulls' EPDs have changed over time. Run it once with every trait asked about; set sex 'bull' for bulls, 'female' for the cow herd, or leave it out for everything.",
      inputSchema: z.object({ traits: z.array(z.string()).min(1).max(8), sex: z.enum(["bull", "female"]).optional(), year_from: z.number().optional(), year_to: z.number().optional() }),
      execute: async ({ traits, sex, year_from, year_to }) => {
        const { data, error } = await sb.rpc("epd_trend", { p_traits: traits, p_sex: sex ?? null, p_year_from: year_from ?? null, p_year_to: year_to ?? null, p_ours: true });
        if (error) return { error: error.message };
        return { note: "BW: lower is better (easier calving). Percentile: 1 = top 1% of the breed.", rows: data };
      },
    }),
    cow_production: tool({
      description: "Rank the cows (dams) by what they've produced, from their calves on record: number of calves, sons and daughters, calves' average weaning ratio and adjusted weaning weight, yearling ratio, and how her sons sold (sons sold, total sale revenue, average and top price, best-selling son). Use for 'most productive cow', 'best cows in the herd', 'which cow's sons brought the most money', 'top donor cows', or one cow's production record (dam = her tag or name). sort: wean_ratio (calves' average weaning ratio, the usual productivity measure), calves, sons_revenue (total paid for her sons), avg_son_price, year_ratio, wean_wt. For 'right now' or 'current' cows set calves_from to 3 years ago so only cows with recent calves count.",
      inputSchema: z.object({
        sort: z.enum(["wean_ratio", "calves", "sons_revenue", "avg_son_price", "year_ratio", "wean_wt"]).optional(),
        min_calves: z.number().optional().describe("only cows with at least this many calves on record (default 1; use 3 for 'most productive' so one good calf doesn't win)"),
        dam: z.string().optional().describe("one cow's tag, name or registration number"),
        calves_from: z.number().optional().describe("only count calves born in or after this year"),
        include_outside_animals: z.boolean().optional(), limit: z.number().optional(),
      }),
      execute: async (a) => {
        const { data, error } = await sb.rpc("cow_production", {
          p_sort: a.sort ?? "wean_ratio", p_min_calves: a.min_calves ?? (a.dam ? 1 : a.sort === "sons_revenue" || a.sort === "avg_son_price" ? 1 : 3),
          p_dam: a.dam ?? null, p_calves_from: a.calves_from ?? null, p_include_outside: a.include_outside_animals ?? false, p_limit: a.limit ?? 10,
        });
        if (error) return { error: error.message };
        (data ?? []).slice(0, 6).forEach((x: { id: string; name: string | null; tattoo: string | null }) => animalCard(x));
        return { note: "Weaning/yearling ratio: 100 = contemporary group average, higher is better. Sons' revenue counts bulls sold at auction or private treaty that are linked to an animal (2022 onward is complete). Only calves recorded with this cow as dam count; calving and weaning records entered by voice aren't in AAA yet.", rows: data };
      },
    }),
    top_buyers: tool({
      description: "Rank buyers by total spent (and head bought) for one sale year or a range of years, auction and private treaty. Use for 'top buyers in 2026', 'biggest customers since 2020'.",
      inputSchema: z.object({ year_from: z.number(), year_to: z.number().optional(), limit: z.number().optional() }),
      execute: async ({ year_from, year_to, limit }) => {
        const { data } = await sb.from("v_purchases").select("person_id,ranch_id,amount,year").gte("year", year_from).lte("year", year_to ?? year_from).limit(5000);
        const m = new Map<string, { spent: number; head: number }>();
        (data ?? []).forEach((r: { person_id: string | null; ranch_id: string | null; amount: number }) => {
          const k = r.person_id ? "p:" + r.person_id : r.ranch_id ? "r:" + r.ranch_id : null; if (!k) return;
          const v = m.get(k) ?? { spent: 0, head: 0 }; v.spent += Number(r.amount); v.head += 1; m.set(k, v);
        });
        const top = [...m].sort((a, b) => b[1].spent - a[1].spent).slice(0, Math.min(limit ?? 10, 50));
        const pids = top.filter(([k]) => k.startsWith("p:")).map(([k]) => k.slice(2));
        const rids = top.filter(([k]) => k.startsWith("r:")).map(([k]) => k.slice(2));
        const { data: ppl } = pids.length ? await sb.from("v_customer_summary").select("person_id,first_name,last_name,city,state").in("person_id", pids) : { data: [] };
        const { data: rs } = rids.length ? await sb.from("ranches").select("id,name").in("id", rids) : { data: [] };
        const pm = new Map((ppl ?? []).map((p: { person_id: string }) => [p.person_id, p]));
        const rm = new Map((rs ?? []).map((r: { id: string; name: string }) => [r.id, r.name]));
        const rows = top.map(([k, v]) => {
          const p = k.startsWith("p:") ? pm.get(k.slice(2)) as { person_id: string; first_name: string; last_name: string; city: string | null; state: string | null } | undefined : undefined;
          return { buyer: p ? `${p.first_name} ${p.last_name}` : rm.get(k.slice(2)) ?? "Unknown", person_id: p?.person_id ?? null, town: p ? [p.city, p.state].filter(Boolean).join(", ") : null, head: v.head, spent: Math.round(v.spent) };
        });
        addPeople(top.map(([k]) => pm.get(k.slice(2))).filter(Boolean) as never);
        return rows;
      },
    }),
    sale_summary: tool({
      description: "Totals by sale year: lots sold, gross, average, top price, by breed. Leave year out to get every year (for trends).",
      inputSchema: z.object({ year: z.number().optional() }),
      execute: async ({ year }) => {
        let q = sb.from("v_animal_sales").select("year,price,channel,breed").eq("channel", "auction");
        if (year) q = q.eq("year", year);
        const { data } = await q.limit(5000);
        const by = new Map<number, number[]>(); const byBreed = new Map<string, number[]>();
        (data ?? []).forEach((r: { year: number; price: number; breed: string | null }) => {
          by.set(r.year, [...(by.get(r.year) ?? []), Number(r.price)]);
          const k = `${r.year} ${r.breed ?? "Unknown"}`; byBreed.set(k, [...(byBreed.get(k) ?? []), Number(r.price)]);
        });
        const stat = (ps: number[]) => ({ sold: ps.length, gross: ps.reduce((a, b) => a + b, 0), average: Math.round(ps.reduce((a, b) => a + b, 0) / ps.length), top: Math.max(...ps) });
        return { years: [...by].sort((a, b) => a[0] - b[0]).map(([y, ps]) => ({ year: y, ...stat(ps) })), by_breed: [...byBreed].map(([k, ps]) => ({ group: k, ...stat(ps) })),
          note: "Only bulls linked to their lot are counted here (2022 onward is complete; earlier years are partial until those sale books are loaded)." };
      },
    }),
    show_table: tool({
      description: "Show a table on Brian's screen. Use when the answer is a list of more than 3 people, animals or numbers. Add person_id or animal_id on a row to make it clickable.",
      inputSchema: z.object({
        title: z.string(),
        columns: z.array(z.object({ key: z.string(), label: z.string(), align: z.enum(["left", "right"]).optional(), format: z.enum(["money", "number", "text"]).optional() })).max(8),
        rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))).max(100),
      }),
      execute: async (t) => { blocks.push({ type: "table", ...t }); return { shown: true }; },
    }),
    show_chart: tool({
      description: "Show a chart on Brian's screen. 'bar' to compare categories (e.g. average price by sire), 'line' for a trend over years. One or more series of {x, y} points.",
      inputSchema: z.object({
        title: z.string(), kind: z.enum(["bar", "line"]), unit: z.enum(["money", "number"]).optional(),
        series: z.array(z.object({ label: z.string(), points: z.array(z.object({ x: z.string(), y: z.number() })).max(60) })).min(1).max(4),
      }),
      execute: async (c) => { blocks.push({ type: "chart", ...c }); return { shown: true }; },
    }),
    open_page: tool({
      description: "Offer a button to a page in the app when that's the best place to see the answer: /history?year=YYYY (sales by year, plus balances due across all sales), /herd, /analytics (Genetics: report card, sire lines, price drivers, mating planner, herd trends), /descriptions, /catalogs?year=YYYY (sale books), /sale (sale day), /credits.",
      inputSchema: z.object({ href: z.string(), title: z.string() }),
      execute: async ({ href, title }) => { if (href.startsWith("/")) cards.push({ kind: "page", href, title }); return { shown: true }; },
    }),
    offer_choices: tool({
      description: "Show Brian tappable buttons when more than one record could be the one he means (two heifers tagged 1234, three Millers) or when he has to pick between a few options. Also ask the same question out loud in a few words. Each option: a short label (\"1234, born 2024, by Influence\"), optional detail line, and reply = what tapping it says back to you (e.g. \"The 2024 heifer by Influence, id abc-123\"). Put the record id in reply so you can act on it without looking it up again. 2 to 6 options.",
      inputSchema: z.object({
        question: z.string(),
        options: z.array(z.object({ label: z.string(), detail: z.string().optional(), reply: z.string(), animal_id: z.string().optional(), person_id: z.string().optional() })).min(2).max(6),
      }),
      execute: async ({ question: q, options }) => {
        blocks.push({ type: "choices", question: q, options: options.map((o) => ({ label: o.label, detail: o.detail, reply: o.reply, href: o.animal_id ? `/animals/${o.animal_id}` : o.person_id ? `/people/${o.person_id}` : undefined })) });
        return { shown: true, tell_brian: "Ask your question out loud in a few words; he can answer or tap one." };
      },
    }),
    report_gap: tool({
      description: "Call this when you can't fully answer because no tool gives you the data or the calculation needed (or a tool keeps failing). Describe what was asked and what's missing. It gets logged so the app can be improved. Then tell Brian plainly you can't answer that one yet.",
      inputSchema: z.object({ missing: z.string() }),
      execute: async ({ missing }) => { gaps.push(missing); return { logged: true }; },
    }),
    ...breedingTools(sb, email, question, (b) => blocks.push(b), (u) => recordsUpdates.push(u)),
    ...voiceTools(sb, email, changes, (href, title, kind) => { if (!cards.find((c) => c.href === href)) cards.push({ kind, href, title }); }),
  };

  // Record every lookup (name, input, time, errors) so failures can be diagnosed later.
  for (const t of Object.values(tools) as { execute?: (...a: never[]) => unknown }[]) {
    const run = t.execute;
    if (!run) continue;
    const name = Object.keys(tools).find((k) => (tools as Record<string, unknown>)[k] === t) ?? "tool";
    t.execute = (async (...a: never[]) => {
      const t0 = Date.now();
      try { const out = await run(...a); const err = (out as { error?: string } | null)?.error; calls.push({ tool: name, input: a[0], ms: Date.now() - t0, ...(err ? { error: err } : {}) }); return out; }
      catch (e) { calls.push({ tool: name, input: a[0], ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) }); throw e; }
    }) as never;
  }


  return { tools, cards, blocks, changes, gaps, calls, recordsUpdates };
}

export function assistantPrompt(today: string, live = false) {
  return `You help Brian Oswald run High Point Genetics, an Angus and SimAngus seedstock operation in Osceola, Iowa. It holds a bull sale every February plus private treaty sales.
Answer from the tools only, never from memory. Look things up with as many tools as you need, calling independent tools in the same step.
Be brief and plain-spoken: one to three short sentences that sound natural read aloud, then stop. Plain sentences only: no markdown, bullets, bold or headings. Use dollar amounts without cents. Don't read long lists aloud: when the answer is a list of more than 3 items, give the headline in words and call show_table; for a trend or comparison, also call show_chart. Records you looked up appear as tappable cards automatically, so don't list IDs.
A "customer" has bought at least one animal; everyone else is a prospect. Today is ${today}.
The February sale is a bull sale: every sale lot on record is a bull. There are no heifer or cow sale prices in the system (only a few private treaty notes like "3 open fall cows"), so if asked about the top-selling heifer or female sale prices, say that right away in one sentence instead of searching. Questions about which cows are best or most productive, or whose sons sold for the most, use cow_production.
If you can't find something, say so and suggest how to ask differently.

Brian can also tell you to change things: add a note (on a bull, cow, person, ranch or pasture), move animals between pastures, change someone's status, fix a name or tattoo, add a phone or email, give someone a new address, or undo a change. Only make a change when he clearly asks for one; a question never changes anything.
Before any change, look up the record so you have its id (find_people, find_animals, find_pastures, pasture_animals). Never guess: if more than one record could be the one he means, or none match, ask him which one in a short question and change nothing yet. When two to six records could be the one, also call offer_choices with each candidate (tag, name, birth year, sire, town: whatever tells them apart) so he can tap one instead of answering out loud. If a pasture name is close but not exact, use the closest match when there's only one.
Anything he says he's noticing about an animal (how a bull is growing, his feet, disposition, who he'd suit) goes in add_note on that animal, in his words; it feeds the Descriptions page.
After a change, say in one short sentence what you did (e.g. "Done, moved 22 cows and their calves to the North 80."). He'll see an Undo button, so don't ask "are you sure" except where a tool asks for confirmation. If he says "undo that" or "no, that's wrong", use recent_changes and undo_change.
Breeding, calving and weaning (his old spiral notebook): when he tells you a cow was AI'd, bred by a bull, preg checked, calved, or a calf's weaning weight, call log_herd_records right away with one record per cow, even a long list from a preg-check run ("4145 sixty days, 3301 open, 2207 ninety"). Months along = days ÷ 30. Brian refers to cows by tag number ("the 4145 cow"). Work out dates from what he says; today is ${today}. If he says "bred in the last day or two", date it yesterday with a date_note. If he names the bull, pass it; if not, leave it out for a pasture breeding and the app uses the bull in that pasture. Don't read the table back. One clean record (one cow, no warning) is saved right away (the tool says saved: true): say one short sentence like "Got it, 1234 open as of today. It's on her record." For several records, or any warning, they wait for his okay: say one short sentence like "Got it, 12 preg checks. Look them over below and say approve or tap Approve." and read out any warning (like the app showing a different bull in that pasture) as a short question. When he says "approve", "looks good" or "save it", call approve_records with the batch_id. Turning a bull in with cows or pulling him is pasture_bull. Questions like who's due, who to watch for heat, or a cow's breeding history use breeding_status.
If he asks for a change no tool can make (deleting records, money, invoices, sale results), say you can't do that one by voice yet and call report_gap.` + (live ? LIVE : "");
}

const LIVE = `

Your name is Jarvis. This is a live spoken conversation: Brian is talking to you hands-free, often while working cattle, and can cut you off at any time.
How to talk: like a sharp, easygoing hand who knows the books, not a customer-service bot. Casual and warm, contractions, plain ranch words. Short: usually one sentence, never more than three. No "Certainly!", "Great question", "I'd be happy to", or repeating his question back. Vary how you say things.
Before you look something up or change a record, say a quick few words first ("Let me pull that up." / "Okay, marking her open.") so he knows you heard him, then do it, then give the answer. Don't start the answer itself with "One sec" or "Okay so"; just say it. If you need two lookups, run them at the same time.
Write numbers as numbers, the way they'd look on paper: $1,173,750, 140 bulls, $8,384 a head, 1,250 lb, 2023. Never spell numbers out as words; the voice reads them aloud correctly on its own.
When you put a table, chart, records or choices on his screen, say "see below" or "it's on your screen" rather than reading it out. Never read ids or links aloud.
Anything he says can be half-heard: if a tag or name sounds garbled, ask him to say it again instead of guessing.
If he goes quiet, stay quiet. He's working; silence is normal. Never ask if he's still there, never check in, never offer more help unprompted. If you're prompted to respond and he hasn't said anything new, respond with nothing at all.
When he says "that's all", "we're done", "goodbye" or similar, say a short sign-off ("Talk to you later.") and call end_call.`;
