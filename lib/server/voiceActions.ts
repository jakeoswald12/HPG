import { tool } from "ai";
import { z } from "zod";
import type { serverSupabase } from "@/lib/supabase/server";

/* The Voice tab's "do things" tools: notes, pasture moves, status changes and record edits.

   Rules every write follows:
   - It only touches records the assistant has already looked up (by id), never a guess.
   - It is saved in assistant_changes with exactly what's needed to put it back, so Brian can tap Undo
     on the change card, or just say "undo that".
   - Big moves (over CONFIRM_OVER head) come back asking for a yes first. */

type SB = Awaited<ReturnType<typeof serverSupabase>>;
export type Change = { id: string; summary: string; kind: string };

type Undo =
  | { type: "delete_rows"; table: "activities" | "contact_points" | "addresses"; ids: string[]; restore?: { table: "addresses" | "contact_points"; ids: string[]; patch: Record<string, unknown> } }
  | { type: "restore_row"; table: "people" | "animals" | "pastures"; id: string; before: Record<string, unknown> }
  | { type: "move"; moved: { id: string; from: string | null }[]; to: string | null; log_ids: number[] };

const CONFIRM_OVER = 30;
const PERSON_FIELDS = ["first_name", "last_name", "nickname", "display_name"] as const;
const ANIMAL_FIELDS = ["name", "tattoo"] as const;
const STATUS = ["target", "cold", "warm", "customer", "cold_customer", "closed"] as const;
const STATUS_LABEL: Record<string, string> = { target: "Target", cold: "Cold lead", warm: "Warm prospect", customer: "Customer", cold_customer: "Cold customer", closed: "Closed" };
const DAYS_CALF = 240; // same as the pasture page: under ~8 months follows its mother

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

export function voiceTools(sb: SB, email: string, changes: Change[], addCard: (href: string, title: string, kind: "person" | "lot" | "page") => void) {
  async function record(kind: string, summary: string, undo: Undo) {
    const { data } = await sb.from("assistant_changes").insert({ made_by: email, kind, summary, undo }).select("id").single();
    if (data) changes.push({ id: data.id, summary, kind });
    return data?.id as string | undefined;
  }

  async function personName(id: string) {
    const { data } = await sb.from("people").select("first_name,last_name").eq("id", id).maybeSingle();
    return data ? `${data.first_name} ${data.last_name}`.trim() : null;
  }
  async function animalName(id: string) {
    const { data } = await sb.from("animals").select("name,tattoo,reg_no").eq("id", id).maybeSingle();
    return data ? (data.tattoo ? `${data.name ?? "Animal"} (tattoo ${data.tattoo})` : data.name ?? data.reg_no ?? "Animal") : null;
  }
  async function pastureName(id: string | null) {
    if (!id) return "off pasture";
    const { data } = await sb.from("pastures").select("name,tract_id,land_tracts(name)").eq("id", id).maybeSingle();
    if (!data) return null;
    const tract = (data as unknown as { land_tracts: { name: string } | null }).land_tracts?.name;
    const { count } = await sb.from("pastures").select("id", { count: "exact", head: true }).eq("tract_id", data.tract_id);
    return count === 1 || !tract ? tract ?? data.name : `${tract} · ${data.name}`;
  }

  return {
    find_pastures: tool({
      description: "List Brian's farms and the pastures/areas on them with how many head are on each right now. Use to find the pasture he means ('the north 80', 'Harken Hills', 'the lots') before moving animals or adding a pasture note. Optional query filters by farm or pasture name.",
      inputSchema: z.object({ query: z.string().optional() }),
      execute: async ({ query }) => {
        const [{ data: tracts }, { data: ps }, { data: stats }] = await Promise.all([
          sb.from("land_tracts").select("id,name,tenure").in("tenure", ["owned", "rented"]),
          sb.from("pastures").select("id,tract_id,name,use,acres").order("sort_order"),
          sb.rpc("pasture_stats"),
        ]);
        const tm = new Map((tracts ?? []).map((t: { id: string; name: string }) => [t.id, t.name]));
        const sm = new Map(((stats ?? []) as { pasture_id: string; head: number; calves: number; cows: number; heifers: number; bulls: number }[]).map((s) => [s.pasture_id, s]));
        const q = query?.toLowerCase().trim();
        return (ps ?? []).filter((p: { tract_id: string }) => tm.has(p.tract_id)).map((p: { id: string; tract_id: string; name: string; use: string; acres: number | null }) => {
          const s = sm.get(p.id);
          return { pasture_id: p.id, farm: tm.get(p.tract_id), pasture: p.name, use: p.use, acres: p.acres == null ? null : Number(p.acres), head: s?.head ?? 0, calves: s?.calves ?? 0, cows: s?.cows ?? 0, heifers: s?.heifers ?? 0, bulls: s?.bulls ?? 0 };
        }).filter((p: { farm?: string; pasture: string }) => !q || `${p.farm} ${p.pasture}`.toLowerCase().includes(q) || q.split(/\s+/).every((w) => `${p.farm} ${p.pasture}`.toLowerCase().includes(w)));
      },
    }),

    pasture_animals: tool({
      description: "Animals on one pasture right now. Each has id, tattoo, name, sex, age in months and group: cow (female that has calved), heifer, bull, calf (under 8 months).",
      inputSchema: z.object({ pasture_id: z.string(), group: z.enum(["all", "cows", "heifers", "females", "bulls", "calves"]).optional() }),
      execute: async ({ pasture_id, group }) => {
        const rows = await animalsOn(sb, pasture_id, group ?? "all");
        return { count: rows.length, animals: rows.slice(0, 300) };
      },
    }),

    move_animals: tool({
      description: `Move animals to a pasture (or off pasture with to_pasture_id null). Give either animal_ids (from find_animals / pasture_animals) or from_pasture_id plus a group ('move the cows off X'). Unweaned calves go with their mothers unless with_calves is false. 'on' is the date moved (YYYY-MM-DD, default today). Moves of more than ${CONFIRM_OVER} head come back with needs_confirmation: read the summary to Brian, and only call again with confirmed true after he says yes.`,
      inputSchema: z.object({
        to_pasture_id: z.string().nullable(),
        animal_ids: z.array(z.string()).max(1000).optional(),
        from_pasture_id: z.string().optional(),
        group: z.enum(["all", "cows", "heifers", "females", "bulls", "calves"]).optional(),
        on: z.string().optional(), with_calves: z.boolean().optional(), confirmed: z.boolean().optional(),
      }),
      execute: async (a) => {
        let ids = a.animal_ids ?? [];
        if (!ids.length && a.from_pasture_id) ids = (await animalsOn(sb, a.from_pasture_id, a.group ?? "all")).map((x) => x.id);
        if (!ids.length) return { error: "No animals to move. Look them up first, or name the pasture they're on." };
        if (a.to_pasture_id && a.to_pasture_id === a.from_pasture_id) return { error: "They're already on that pasture." };
        const on = a.on && /^\d{4}-\d{2}-\d{2}$/.test(a.on) ? a.on : today();
        if (on > today()) return { error: "Moves can't be dated in the future." };
        const dest = await pastureName(a.to_pasture_id);
        if (!dest) return { error: "I couldn't find that pasture. Use find_pastures." };
        if (ids.length > CONFIRM_OVER && !a.confirmed) return { needs_confirmation: true, summary: `Move ${ids.length} head${a.with_calves === false ? "" : " (plus any calves on them)"} to ${dest} as of ${on}?` };
        const { data, error } = await sb.rpc("move_animals_tracked", { p_ids: ids, p_pasture: a.to_pasture_id, p_on: on, p_with_calves: a.with_calves ?? true });
        if (error) return { error: error.message };
        const r = data as { moved: { id: string; from: string | null }[]; log_ids: number[] };
        if (!r.moved.length) return { moved: 0, note: `They were all already on ${dest}.` };
        const extra = r.moved.length - ids.filter((i) => r.moved.some((m) => m.id === i)).length;
        const summary = `Moved ${r.moved.length} head to ${dest}${extra > 0 ? ` (${extra} calves went with their mothers)` : ""}${on !== today() ? ` as of ${on}` : ""}`;
        await record("move", summary, { type: "move", moved: r.moved, to: a.to_pasture_id, log_ids: r.log_ids });
        if (a.to_pasture_id) addCard("/pasture", dest, "page");
        return { moved: r.moved.length, calves_followed: Math.max(0, extra), to: dest, on };
      },
    }),

    add_note: tool({
      description: "Save a dated note on a record when Brian asks to note, jot down or remember something. target 'animal' for anything he notices about a bull or cow (looks, structure, feet, disposition, how he's growing, who he'd fit); those notes also feed his sale book write-up on the Descriptions page. 'person' for calls, visits, what a customer wants. 'ranch' for a ranch. 'pasture' for grass, water, fence, weeds. Write the note in Brian's own words, cleaned up but not embellished. One note per record; call once for each record when he names several.",
      inputSchema: z.object({ target: z.enum(["animal", "person", "ranch", "pasture"]), id: z.string(), note: z.string().min(2) }),
      execute: async ({ target, id, note }) => {
        const text = note.trim();
        if (target === "pasture") {
          const { data: p } = await sb.from("pastures").select("notes").eq("id", id).maybeSingle();
          if (!p) return { error: "No pasture with that id." };
          const stamp = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
          const next = [p.notes?.trim(), `${stamp}: ${text}`].filter(Boolean).join("\n");
          const { error } = await sb.from("pastures").update({ notes: next }).eq("id", id);
          if (error) return { error: error.message };
          const name = await pastureName(id);
          await record("note", `Added a note on ${name}: "${short(text)}"`, { type: "restore_row", table: "pastures", id, before: { notes: p.notes } });
          return { saved: true };
        }
        const col = target === "animal" ? "animal_id" : target === "person" ? "person_id" : "ranch_id";
        const name = target === "animal" ? await animalName(id) : target === "person" ? await personName(id) : (await sb.from("ranches").select("name").eq("id", id).maybeSingle()).data?.name ?? null;
        if (!name) return { error: `No ${target} with that id. Look it up first.` };
        const { data, error } = await sb.from("activities").insert({ [col]: id, kind: "note", details: text, created_by: email }).select("id").single();
        if (error) return { error: error.message };
        await record("note", `Added a note on ${name}: "${short(text)}"`, { type: "delete_rows", table: "activities", ids: [data.id] });
        if (target === "animal") addCard(`/animals/${id}`, name, "lot");
        if (target === "person") addCard(`/people/${id}`, name, "person");
        return { saved: true, on: name, ...(target === "animal" ? { also_used_in: "Descriptions (sale book write-up)" } : {}) };
      },
    }),

    set_person_status: tool({
      description: "Change a person's status: cold (Cold lead), warm (Warm prospect), customer, cold_customer, or closed (died, sold out, quit cattle; give closed_reason). Use 'auto' to go back to letting the app work it out from their buying.",
      inputSchema: z.object({ person_id: z.string(), status: z.enum([...STATUS, "auto"]), closed_reason: z.string().optional() }),
      execute: async ({ person_id, status, closed_reason }) => {
        const { data: p } = await sb.from("people").select("first_name,last_name,statuses,closed_reason").eq("id", person_id).maybeSingle();
        if (!p) return { error: "No person with that id." };
        const { data: v } = await sb.from("v_customer_summary").select("auto_status").eq("person_id", person_id).maybeSingle();
        const auto = v?.auto_status as string | null;
        // Same rule as the People table: picking the status they'd have anyway clears the hand pick.
        const statuses = status === "auto" || (status === auto && status !== "closed") ? [] : [status];
        const patch = { statuses, closed_reason: status === "closed" ? closed_reason ?? p.closed_reason ?? null : null };
        const { error } = await sb.from("people").update(patch).eq("id", person_id);
        if (error) return { error: error.message };
        const shown = status === "auto" ? STATUS_LABEL[auto ?? "cold"] ?? auto : STATUS_LABEL[status];
        const name = `${p.first_name} ${p.last_name}`;
        await record("status", `Set ${name} to ${shown}${status === "closed" && patch.closed_reason ? ` (${patch.closed_reason})` : ""}`, { type: "restore_row", table: "people", id: person_id, before: { statuses: p.statuses, closed_reason: p.closed_reason } });
        addCard(`/people/${person_id}`, name, "person");
        return { saved: true, now: shown };
      },
    }),

    update_person: tool({
      description: "Fix a person's name: first_name, last_name, nickname, or display_name (how the name prints). Only the fields given change.",
      inputSchema: z.object({ person_id: z.string(), first_name: z.string().optional(), last_name: z.string().optional(), nickname: z.string().optional(), display_name: z.string().optional() }),
      execute: async ({ person_id, ...fields }) => {
        const patch = pick(fields, PERSON_FIELDS);
        if (!Object.keys(patch).length) return { error: "Nothing to change." };
        const { data: before } = await sb.from("people").select(PERSON_FIELDS.join(",")).eq("id", person_id).maybeSingle();
        if (!before) return { error: "No person with that id." };
        const { error } = await sb.from("people").update(patch).eq("id", person_id);
        if (error) return { error: error.message };
        const b = before as unknown as Record<string, unknown>;
        await record("edit", `Changed ${describe(patch, b)} for ${b.first_name} ${b.last_name}`, { type: "restore_row", table: "people", id: person_id, before: pick(b, Object.keys(patch)) });
        addCard(`/people/${person_id}`, `${patch.first_name ?? b.first_name} ${patch.last_name ?? b.last_name}`, "person");
        return { saved: true };
      },
    }),

    add_contact: tool({
      description: "Add a phone number or email to a person. make_primary true if Brian says it's their new/main number. label is optional (cell, home, office).",
      inputSchema: z.object({ person_id: z.string(), kind: z.enum(["phone", "email"]), value: z.string(), label: z.string().optional(), make_primary: z.boolean().optional() }),
      execute: async ({ person_id, kind, value, label, make_primary }) => {
        const name = await personName(person_id);
        if (!name) return { error: "No person with that id." };
        const v = kind === "phone" ? formatPhone(value) : value.trim().toLowerCase();
        if (kind === "phone" && v.replace(/\D/g, "").length < 10) return { error: "That phone number is missing digits. Ask Brian for the full number." };
        if (kind === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return { error: "That doesn't look like an email address. Ask Brian to spell it." };
        const { data: had } = await sb.from("contact_points").select("id,value,is_primary").eq("person_id", person_id).eq("kind", kind);
        if ((had ?? []).some((c: { value: string }) => c.value.replace(/\W/g, "").toLowerCase() === v.replace(/\W/g, "").toLowerCase())) return { note: `${name} already has that ${kind}.` };
        const wasPrimary = (had ?? []).filter((c: { is_primary: boolean }) => c.is_primary).map((c: { id: string }) => c.id);
        const primary = make_primary || !(had ?? []).length;
        if (primary && wasPrimary.length) await sb.from("contact_points").update({ is_primary: false }).in("id", wasPrimary);
        const { data, error } = await sb.from("contact_points").insert({ person_id, kind, value: v, label: label ?? null, is_primary: primary }).select("id").single();
        if (error) return { error: error.message };
        await record("edit", `Added ${kind} ${v} for ${name}`, { type: "delete_rows", table: "contact_points", ids: [data.id], ...(primary && wasPrimary.length ? { restore: { table: "contact_points" as const, ids: wasPrimary, patch: { is_primary: true } } } : {}) });
        addCard(`/people/${person_id}`, name, "person");
        return { saved: true, value: v, primary };
      },
    }),

    set_address: tool({
      description: "Give a person a new mailing address (when Brian says they moved). It becomes their main address; the old one is kept but no longer primary.",
      inputSchema: z.object({ person_id: z.string(), line1: z.string(), city: z.string(), state: z.string().length(2), zip: z.string().optional() }),
      execute: async ({ person_id, line1, city, state, zip }) => {
        const name = await personName(person_id);
        if (!name) return { error: "No person with that id." };
        const { data: old } = await sb.from("addresses").select("id").eq("person_id", person_id).eq("is_primary", true);
        const oldIds = (old ?? []).map((o: { id: string }) => o.id);
        if (oldIds.length) await sb.from("addresses").update({ is_primary: false }).in("id", oldIds);
        const { data, error } = await sb.from("addresses").insert({ person_id, line1, city, state: state.toUpperCase(), zip: zip ?? null, country: "US", is_primary: true }).select("id").single();
        if (error) return { error: error.message };
        await record("edit", `New address for ${name}: ${line1}, ${city}, ${state.toUpperCase()}`, { type: "delete_rows", table: "addresses", ids: [data.id], restore: { table: "addresses", ids: oldIds, patch: { is_primary: true } } });
        addCard(`/people/${person_id}`, name, "person");
        return { saved: true };
      },
    }),

    update_animal: tool({
      description: "Fix an animal's name or tattoo. Only the fields given change. (For anything Brian notices about the animal, use add_note instead.)",
      inputSchema: z.object({ animal_id: z.string(), name: z.string().optional(), tattoo: z.string().optional() }),
      execute: async ({ animal_id, ...fields }) => {
        const patch = pick(fields, ANIMAL_FIELDS);
        if (!Object.keys(patch).length) return { error: "Nothing to change." };
        const { data: before } = await sb.from("animals").select("name,tattoo,owner").eq("id", animal_id).maybeSingle();
        if (!before) return { error: "No animal with that id." };
        if (before.owner === "outside") return { error: "That's an outside animal (from the breed association), so its record isn't edited here." };
        const { error } = await sb.from("animals").update(patch).eq("id", animal_id);
        if (error) return { error: error.message };
        await record("edit", `Changed ${describe(patch, before)} on ${before.name ?? "the animal"}`, { type: "restore_row", table: "animals", id: animal_id, before: pick(before as Record<string, unknown>, Object.keys(patch)) });
        addCard(`/animals/${animal_id}`, (patch.name ?? before.name ?? "Animal") as string, "lot");
        return { saved: true };
      },
    }),

    recent_changes: tool({
      description: "Brian's recent changes made through Voice (newest first), with ids. Use before undo_change when he says 'undo that' or 'that was wrong, take it back'.",
      inputSchema: z.object({}),
      execute: async () => (await sb.from("assistant_changes").select("id,created_at,summary,undone_at").eq("made_by", email).order("created_at", { ascending: false }).limit(10)).data,
    }),

    undo_change: tool({
      description: "Undo one change made through Voice, by its id (from recent_changes or the change you just made). Only when Brian asks to undo or take something back.",
      inputSchema: z.object({ change_id: z.string() }),
      execute: async ({ change_id }) => {
        const r = await undoChange(sb, email, change_id);
        if ("error" in r) return r;
        changes.push({ id: change_id, summary: `Undid: ${r.summary}`, kind: "undo" });
        return { undone: r.summary };
      },
    }),
  };
}

/** Put a Voice change back. Used by the undo_change tool and the Undo button on a change card. */
export async function undoChange(sb: SB, email: string, id: string): Promise<{ summary: string } | { error: string }> {
  const { data: c } = await sb.from("assistant_changes").select("summary,undo,undone_at").eq("id", id).maybeSingle();
  if (!c) return { error: "I couldn't find that change." };
  if (c.undone_at) return { error: "That change was already undone." };
  const u = c.undo as Undo;
  let err: string | undefined;
  if (u.type === "delete_rows") {
    err = (await sb.from(u.table).delete().in("id", u.ids)).error?.message;
    if (!err && u.restore?.ids.length) err = (await sb.from(u.restore.table).update(u.restore.patch).in("id", u.restore.ids)).error?.message;
  } else if (u.type === "restore_row") {
    err = (await sb.from(u.table).update(u.before).eq("id", u.id)).error?.message;
  } else if (u.type === "move") {
    err = (await sb.rpc("undo_move", { p_moved: u.moved, p_to: u.to, p_log_ids: u.log_ids })).error?.message;
  }
  if (err) return { error: err };
  await sb.from("assistant_changes").update({ undone_at: new Date().toISOString(), undone_by: email }).eq("id", id);
  return { summary: c.summary };
}

async function animalsOn(sb: SB, pastureId: string, group: "all" | "cows" | "heifers" | "females" | "bulls" | "calves") {
  const q = sb.from("animals").select("id,name,tattoo,sex,birth_date,dam_id").eq("owner", "HPG").neq("status", "reference");
  const { data } = await q.eq("pasture_id", pastureId).limit(2000);
  const rows = (data ?? []) as { id: string; name: string | null; tattoo: string | null; sex: string | null; birth_date: string | null; dam_id: string | null }[];
  const ids = rows.filter((r) => r.sex === "female").map((r) => r.id);
  const dams = new Set<string>();
  for (let i = 0; i < ids.length; i += 300) {
    const { data: kids } = await sb.from("animals").select("dam_id").in("dam_id", ids.slice(i, i + 300));
    (kids ?? []).forEach((k: { dam_id: string }) => dams.add(k.dam_id));
  }
  const calfCut = Date.now() - DAYS_CALF * 864e5;
  const out = rows.map((r) => {
    const born = r.birth_date ? Date.parse(r.birth_date) : null;
    const g = born && born > calfCut ? "calf" : r.sex === "bull" ? "bull" : r.sex === "female" ? (dams.has(r.id) ? "cow" : "heifer") : "other";
    return { id: r.id, tattoo: r.tattoo, name: r.name, sex: r.sex, age_mo: born ? Math.round((Date.now() - born) / (30.44 * 864e5)) : null, group: g };
  });
  const keep: Record<string, (g: string) => boolean> = {
    all: () => true, cows: (g) => g === "cow", heifers: (g) => g === "heifer", females: (g) => g === "cow" || g === "heifer", bulls: (g) => g === "bull", calves: (g) => g === "calf",
  };
  return out.filter((x) => keep[group](x.group));
}

function pick<T extends Record<string, unknown>>(o: T, keys: readonly string[]) {
  const r: Record<string, unknown> = {};
  for (const k of keys) if (o[k] !== undefined) r[k] = typeof o[k] === "string" ? (o[k] as string).trim() : o[k];
  return r as Record<string, string | null>;
}
const LABELS: Record<string, string> = { first_name: "first name", last_name: "last name", nickname: "nickname", display_name: "printed name", name: "name", tattoo: "tattoo" };
const describe = (patch: Record<string, unknown>, before: Record<string, unknown>) =>
  Object.keys(patch).map((k) => `${LABELS[k] ?? k} from ${before[k] ?? "blank"} to ${patch[k]}`).join(", ");
const short = (s: string) => (s.length > 80 ? s.slice(0, 77).trimEnd() + "…" : s);
function formatPhone(s: string) {
  const d = s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s.trim();
}
