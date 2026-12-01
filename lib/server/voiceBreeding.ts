import { tool } from "ai";
import { z } from "zod";
import type { serverSupabase } from "@/lib/supabase/server";
import { prepareRecords, saveRecords, GUESS_COLUMNS, type ShownRow } from "@/lib/server/records";
import { addDays, cowSeason, currentBreedingSeason, day, daysBetween, heatWatch, seasonLabel, todayISO, type BreedingEvent, type Calving, type Sire } from "@/lib/repro";

/* Voice tools for the breeding book, calving book and weaning weights.
   log_herd_records saves what Brian said as PENDING and shows him a table with anything the app filled in
   highlighted. Nothing counts until he taps Approve (or says "approve"/"looks good"). */

type SB = Awaited<ReturnType<typeof serverSupabase>>;
export type RecordsBlock = { type: "records"; batch_id: string; title: string; rows: ShownRow[]; highlight: Record<string, string[]>; problems: string[]; approved?: boolean };

const recordSchema = z.object({
  type: z.enum(["ai", "natural", "preg_check", "calving", "weaning"]).describe("ai = artificially inseminated; natural = bred by a bull in the pasture (seen bred, or he says she's bred); preg_check = pregnancy check result; calving = a calf was born; weaning = a weaning weight"),
  cow: z.string().optional().describe("The cow's tag number as he said it (e.g. '4145'). For calving: the mother. For weaning: leave out if he gives the calf's tag."),
  date: z.string().optional().describe("YYYY-MM-DD. Work it out from what he says ('yesterday', 'Tuesday'). If he says 'in the last day or two', use yesterday and fill date_note."),
  date_note: z.string().optional().describe("Why the date is approximate, in a few words, e.g. 'Seen bred, within the last day or two'."),
  sire: z.string().optional().describe("Bull's name exactly as he said it. Leave out for natural breedings when he doesn't name the bull (the app uses the bull in that pasture)."),
  pasture: z.string().optional().describe("Pasture or farm name if he mentions where he is ('east 80 at the Harken farm')."),
  synchronized: z.boolean().optional(),
  days_preg: z.number().optional().describe("Preg check: days pregnant (or months × 30)."),
  open: z.boolean().optional().describe("Preg check: true if she's open."),
  calf_tag: z.string().optional(), calf_sex: z.enum(["bull", "heifer", "steer"]).optional(),
  birth_wt: z.number().optional(), calving_ease: z.number().min(1).max(5).optional().describe("1 no help, 2 some help, 3 pulled hard/mechanical, 4 C-section, 5 abnormal/backwards"),
  dead: z.boolean().optional(), twin: z.boolean().optional(),
  calf: z.string().optional().describe("Weaning: the calf's tag."),
  weight: z.number().optional().describe("Weaning weight in pounds."),
  creep: z.boolean().optional().describe("Weaning: calves were creep fed."),
  notes: z.string().optional(),
});

export function breedingTools(sb: SB, email: string, said: () => string, addBlock: (b: RecordsBlock) => void, onUpdate: (u: { batch_id: string; state: "approved" | "discarded" }) => void = () => {}) {
  async function settle(batch_id: string, action: "approve" | "discard") {
    let n = 0;
    for (const t of ["breeding_events", "calvings", "weanings"] as const) {
      const q = action === "approve"
        ? sb.from(t).update({ status: "confirmed", confirmed_at: new Date().toISOString(), confirmed_by: email }).eq("batch_id", batch_id).eq("status", "pending").select("id")
        : sb.from(t).delete().eq("batch_id", batch_id).eq("status", "pending").select("id");
      const { data } = await q; n += data?.length ?? 0;
    }
    return n;
  }
  return {
    log_herd_records: tool({
      description: `Log breeding records (AI, natural/pasture breeding, preg check), calvings and weaning weights from what Brian says. Give one record per cow; several at once is fine (a whole preg-check run). The app finds each cow by tag, matches the bull, uses the bull in her pasture when he doesn't name one, figures the due date, and shows Brian a table to approve. Records stay pending until he approves. Don't ask him to confirm details first: log it, and the table shows him what the app guessed. Only ask a question when the tool returns a problem it can't solve (unknown tag, no bull).`,
      inputSchema: z.object({ records: z.array(recordSchema).min(1).max(200) }),
      execute: async ({ records }) => {
        const { prepared, problems } = await prepareRecords(sb, records, { voice: true, said: said() });
        let saved: { batch_id: string; rows: ShownRow[] } | null = null;
        if (prepared.length) saved = await saveRecords(sb, prepared, { voice: true, said: said(), email });
        // One clean record (one cow, nothing the app had to warn about) goes straight in, with Undo on the card.
        // Several at once, or anything with a warning or a problem, waits for Brian's okay.
        const clean = !!saved && saved.rows.length === 1 && !problems.length && !saved.rows[0].warn;
        if (clean && saved) await settle(saved.batch_id, "approve");
        if (saved) addBlock({ type: "records", batch_id: saved.batch_id, title: titleFor(records.map((r) => r.type)), rows: saved.rows, highlight: GUESS_COLUMNS, problems: problems.map((p) => p.error), approved: clean });
        if (clean) return {
          saved: true, rows: saved?.rows.map((r) => ({ ...Object.fromEntries(r.cells), filled_in_by_app: r.guessed })),
          tell_brian: "It's saved (he can tap Undo). Say in one short sentence what you recorded.",
        };
        return {
          logged_pending_approval: saved?.rows.length ?? 0,
          rows: saved?.rows.map((r) => ({ ...Object.fromEntries(r.cells), filled_in_by_app: r.guessed, warning: r.warn })),
          problems: problems.map((p) => ({ cow: p.input.cow ?? p.input.calf, problem: p.error })),
          tell_brian: "Say in one short sentence what you logged and that the highlighted cells are the app's guesses to check before he taps Approve. Read any warning. Ask about each problem.",
        };
      },
    }),

    approve_records: tool({
      description: "Approve or throw out the records just logged, when Brian says 'approve', 'looks good', 'save it', or 'scrap that'. Uses the batch from the last log_herd_records.",
      inputSchema: z.object({ batch_id: z.string(), action: z.enum(["approve", "discard"]) }),
      execute: async ({ batch_id, action }) => {
        const n = await settle(batch_id, action);
        if (n) onUpdate({ batch_id, state: action === "approve" ? "approved" : "discarded" });
        return { [action === "approve" ? "approved" : "discarded"]: n };
      },
    }),

    pasture_bull: tool({
      description: "Put a bull in a pasture with the cows (turn-in) or pull him out (turn-out). The app then knows who's breeding the cows there. Find the pasture with find_pastures first.",
      inputSchema: z.object({ action: z.enum(["in", "out"]), pasture_id: z.string(), bull: z.string().describe("Bull's name or tag as he said it"), date: z.string().optional() }),
      execute: async ({ action, pasture_id, bull, date }) => {
        const on = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayISO();
        const { data: sires } = await sb.from("breeding_sires").select("*");
        const words = bull.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
        const hit = ((sires ?? []) as Sire[]).map((s) => ({ s, n: words.filter((w) => `${s.name} ${s.tag ?? ""}`.toLowerCase().includes(w)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.s;
        let sire = hit;
        if (!sire) {
          let q = sb.from("animals").select("id,name,reg_no,association,owner").eq("sex", "bull");
          words.forEach((w) => { q = q.ilike("name", `%${w}%`); });
          const { data: a } = await q.limit(1);
          if (!a?.[0]) return { error: `I couldn't find a bull called ${bull}.` };
          const { data: made } = await sb.from("breeding_sires").insert({ animal_id: a[0].id, name: a[0].name, reg_no: a[0].reg_no, assn: (a[0].association ?? "AAA").trim() || "AAA", kind: "herd" }).select("*").single();
          sire = made as Sire;
        }
        if (action === "in") {
          const { error } = await sb.from("pasture_bulls").insert({ pasture_id, sire_id: sire.id, turned_in: on, created_by: email });
          if (error) return { error: error.message };
          return { done: `${sire.name} turned in on ${day(on)}` };
        }
        const { data, error } = await sb.from("pasture_bulls").update({ turned_out: on }).eq("pasture_id", pasture_id).eq("sire_id", sire.id).is("turned_out", null).select("id");
        if (error) return { error: error.message };
        return data?.length ? { done: `${sire.name} pulled on ${day(on)}` } : { error: `${sire.name} isn't listed in that pasture.` };
      },
    }),

    breeding_status: tool({
      description: "Answer breeding and calving questions: who's due soon, when a cow is due, which cows to watch for heat, how many are bred/open this season, which bull is in each pasture. Optional cow tag for one cow's history.",
      inputSchema: z.object({ cow: z.string().optional(), due_within_days: z.number().optional() }),
      execute: async ({ cow, due_within_days }) => {
        const today = todayISO();
        const [{ data: ev }, { data: cv }, { data: si }, { data: pb }] = await Promise.all([
          sb.from("breeding_events").select("*").gte("event_on", addDays(today, -500)),
          sb.from("calvings").select("*").gte("born_on", addDays(today, -500)),
          sb.from("breeding_sires").select("*"),
          sb.from("pasture_bulls").select("pasture_id,sire_id,turned_in,turned_out,pastures(name,land_tracts(name))").is("turned_out", null),
        ]);
        const events = (ev ?? []) as BreedingEvent[]; const calvings = (cv ?? []) as Calving[];
        const sires = new Map(((si ?? []) as Sire[]).map((s) => [s.id, s]));
        const ids = [...new Set(events.map((e) => e.cow_id))];
        const { data: cows } = ids.length ? await sb.from("animals").select("id,tattoo,name").in("id", ids.slice(0, 1000)) : { data: [] };
        const tag = new Map((cows ?? []).map((c: { id: string; tattoo: string | null }) => [c.id, c.tattoo]));
        const sireName = (id: string | null) => (id ? sires.get(id)?.name ?? null : null);
        const bulls = ((pb ?? []) as unknown as { sire_id: string; turned_in: string; pastures: { name: string; land_tracts: { name: string } | null } | null }[])
          .map((b) => ({ pasture: [b.pastures?.land_tracts?.name, b.pastures?.name].filter(Boolean).join(" · "), bull: sireName(b.sire_id), in_since: b.turned_in }));
        if (cow) {
          const id = [...tag].find(([, t]) => (t ?? "").toLowerCase() === cow.toLowerCase())?.[0];
          if (!id) return { note: `No breeding records for ${cow} yet.` };
          return {
            history: events.filter((e) => e.cow_id === id).sort((a, b) => a.event_on.localeCompare(b.event_on)).map((e) => ({ what: e.kind, on: e.event_on, bull: sireName(e.sire_id), days_preg: e.days_preg, result: e.result, due: e.due_on, approved: e.status === "confirmed" })),
            calves: calvings.filter((c) => c.dam_id === id).map((c) => ({ born: c.born_on, tag: c.calf_tag, sex: c.sex, bw: c.birth_wt, sire: sireName(c.sire_id) })),
          };
        }
        const key = currentBreedingSeason(today);
        const per = ids.map((id) => cowSeason(id, key, events, calvings, sires));
        const counts = per.reduce<Record<string, number>>((m, s) => ({ ...m, [s.state]: (m[s.state] ?? 0) + 1 }), {});
        const within = due_within_days ?? 21;
        const dueSoon = ids.map((id) => cowSeason(id, seasonKeyForDue(today), events, calvings, sires)).filter((s) => s.due && s.state !== "calved" && s.state !== "open" && daysBetween(today, s.due) >= -7 && daysBetween(today, s.due) <= within)
          .map((s) => ({ cow: tag.get(s.cow_id), due: s.due, sire: sireName(s.likelySire) })).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
        return {
          breeding_season: seasonLabel(key), counts, bulls_out: bulls,
          watch_for_heat: heatWatch(events, today).map((h) => ({ cow: tag.get(h.cow_id), ai_on: h.ai.event_on, days_since: h.day, ai_sire: sireName(h.ai.sire_id) })),
          due_soon: dueSoon,
        };
      },
    }),
  };
}

const seasonKeyForDue = (today: string) => { const m = +today.slice(5, 7), y = +today.slice(0, 4); return m <= 6 ? `spring-${y}` : `fall-${y}`; };
function titleFor(types: string[]) {
  const u = [...new Set(types)];
  if (u.length > 1) return "Records to approve";
  return ({ ai: "AI services to approve", natural: "Breedings to approve", preg_check: "Preg checks to approve", calving: "Calvings to approve", weaning: "Weaning weights to approve" } as Record<string, string>)[u[0]] ?? "Records to approve";
}
