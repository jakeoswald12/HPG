import { generateText, tool, isStepCount } from "ai";
import { z } from "zod";
import { serverSupabase } from "@/lib/supabase/server";

export const maxDuration = 60;

type Card = { kind: "person" | "lot" | "invoice"; href: string; title: string; subtitle?: string };

export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { messages } = (await req.json()) as { messages: { role: "user" | "assistant"; content: string }[] };
  const cards: Card[] = [];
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
        (data ?? []).slice(0, 6).forEach((a: { id: string; name: string | null; reg_no: string | null }) => cards.push({ kind: "lot", href: `/animals/${a.id}`, title: a.name ?? a.reg_no ?? "Animal" }));
        return (data ?? []).map((a: { id: string; eval: { epd?: Record<string, number> } | null }) => ({ ...a, eval: a.eval?.epd, sales: (s ?? []).filter((x: { animal_id: string }) => x.animal_id === a.id) }));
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
    add_note: tool({
      description: "Save a note on a person's record (a call, visit, what they're looking for). Only use when the user asks to add or save a note.",
      inputSchema: z.object({ person_id: z.string(), note: z.string() }),
      execute: async ({ person_id, note }) => {
        const { error } = await sb.from("activities").insert({ person_id, kind: "note", details: note, created_by: auth.user!.email });
        return error ? { error: error.message } : { saved: true };
      },
    }),
  };

  try {
    const result = await generateText({
      model: "anthropic/claude-sonnet-5.5",
      system: `You help Brian Oswald run High Point Genetics, an Angus and SimAngus seedstock operation in Osceola, Iowa. It holds a bull sale every February plus private treaty sales.
Answer from the tools only, never from memory. Be brief and plain-spoken: one to three short sentences that sound natural read aloud, then stop. Use dollar amounts without cents.
A "customer" has bought at least one animal; everyone else is a prospect. Today is ${new Date().toISOString().slice(0, 10)}.
If you can't find something, say so and suggest how to ask differently.`,
      messages,
      tools,
      stopWhen: isStepCount(8),
    });
    return Response.json({ text: result.text, cards });
  } catch (e: unknown) {
    const m = e instanceof Error ? e.message : String(e);
    if (/credits|free tier|no_providers|RestrictedModels/i.test(m)) return Response.json({ text: "The assistant isn't switched on yet: its AI account needs credits added.", cards }, { status: 503 });
    return Response.json({ text: "Sorry, I couldn't reach the assistant just now.", error: e instanceof Error ? e.message : String(e), cards }, { status: 500 });
  }
}
