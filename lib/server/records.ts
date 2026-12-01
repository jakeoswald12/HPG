import type { serverSupabase } from "@/lib/supabase/server";
import {
  DEFAULT_GESTATION, WEAN_MAX_DAYS, WEAN_MIN_DAYS, addDays, adj205, attributeCheck, day, daysBetween, isISO, seasonOf, sireCheck, todayISO,
  type BreedingEvent, type Sire,
} from "@/lib/repro";

/* Turns breeding, preg check, calving and weaning records (said to Voice, or typed into a form) into rows.
   - Finds the cow by tag, the bull by name, the pasture by name, and fills in what Brian left out
     (the pasture's bull, today's date, due date, the likely sire of a calf).
   - Everything it filled in itself goes in `guesses` with the reason, so the approval card can highlight it.
   - Voice records are saved as "pending" until Brian taps Approve. Forms save them confirmed. */

type SB = Awaited<ReturnType<typeof serverSupabase>>;

export type RecordIn = {
  type: "ai" | "natural" | "preg_check" | "calving" | "weaning";
  cow?: string;            // cow's tag (for calving: the mother; for weaning: the calf's tag, or leave out and give the mother)
  cow_id?: string;
  date?: string;           // YYYY-MM-DD
  date_note?: string;      // why the date is approximate, e.g. "bred in the last day or two"
  sire?: string;           // bull's name as Brian said it
  sire_id?: string;
  pasture?: string;
  pasture_id?: string;
  synchronized?: boolean;
  days_preg?: number;
  open?: boolean;
  calf_tag?: string;
  calf_sex?: "bull" | "heifer" | "steer";
  birth_wt?: number;
  calving_ease?: number;
  dead?: boolean;
  twin?: boolean;
  calf?: string;           // weaning: the calf's tag
  calf_id?: string;
  weight?: number;
  creep?: boolean;
  notes?: string;
};

export type ShownRow = { id: string; type: RecordIn["type"]; cells: [string, string][]; guessed: string[]; warn?: string };
export type Prepared = { table: "breeding_events" | "calvings" | "weanings"; row: Record<string, unknown>; shown: ShownRow };
export type Problem = { input: RecordIn; error: string };

type Cow = { id: string; name: string | null; tattoo: string | null; birth_date: string | null; pasture_id: string | null; sex: string | null; reg_no: string | null };

export async function prepareRecords(sb: SB, inputs: RecordIn[], opts: { voice: boolean; said?: string }) {
  const today = todayISO();
  const [{ data: sireRows }, { data: pbRows }, { data: pastureRows }] = await Promise.all([
    sb.from("breeding_sires").select("*"),
    sb.from("pasture_bulls").select("*"),
    sb.from("pastures").select("id,name,tract_id,land_tracts(name)"),
  ]);
  const sires = new Map(((sireRows ?? []) as Sire[]).map((s) => [s.id, s]));
  const pastures = (pastureRows ?? []) as unknown as { id: string; name: string; land_tracts: { name: string } | null }[];
  const pastureLabel = (id: string | null) => { const p = pastures.find((x) => x.id === id); return p ? [p.land_tracts?.name, p.name].filter(Boolean).join(" · ") : "—"; };
  const sireName = (id: string | null) => (id ? sires.get(id)?.name ?? "?" : "—");

  const out: Prepared[] = [];
  const problems: Problem[] = [];

  for (const r of inputs) {
    try {
      const guessed: Record<string, string> = {};
      const warn: string[] = [];
      const date = isISO(r.date) ? r.date : today;
      if (!isISO(r.date)) guessed.date = "No date given, used today";
      if (r.date_note) guessed.date = r.date_note;
      if (date > today) throw new Error(`The date ${date} is in the future.`);

      if (r.type === "weaning") {
        const calf = await findCalf(sb, r);
        if ("error" in calf) throw new Error(calf.error);
        if (calf.guess) guessed.calf = calf.guess;
        if (!r.weight || r.weight < 150 || r.weight > 1300) throw new Error(`Weaning weight ${r.weight ?? "(none)"} isn't between 150 and 1,300 lb.`);
        const age = calf.born ? daysBetween(calf.born, date) : null;
        if (age != null && (age < WEAN_MIN_DAYS || age > WEAN_MAX_DAYS)) warn.push(`Calf is ${age} days old. AAA only takes weaning weights at ${WEAN_MIN_DAYS}–${WEAN_MAX_DAYS} days.`);
        if (r.creep == null) guessed.creep = "Not said; marked not creep fed";
        const row = { calving_id: calf.calving_id, calf_animal_id: calf.animal_id, weighed_on: date, weight: r.weight, creep: !!r.creep, notes: r.notes ?? null };
        const a = age != null ? adj205(r.weight, calf.bw, age) : null;
        out.push({ table: "weanings", row: { ...row, guesses: guessed }, shown: {
          id: "", type: "weaning", guessed: Object.keys(guessed).map(lbl), warn: warn.join(" ") || undefined,
          cells: [["Calf", calf.label], ["Weighed", day(date, true)], ["Weight", `${r.weight} lb`], ["Age", age != null ? `${age} days` : "—"], ["Adj. 205", a ? `${a} lb` : "—"], ["Creep fed", r.creep ? "Yes" : "No"]],
        } });
        continue;
      }

      const cow = await findCow(sb, r);
      if ("error" in cow) throw new Error(cow.error);
      if (cow.guess) guessed.cow = cow.guess;
      const cowLabel = `${cow.c.tattoo ?? "?"}${cow.c.name ? ` · ${cow.c.name.replace(/^High ?Point /i, "")}` : ""}`;

      // The cow's services, for preg checks and calvings.
      const { data: evs } = await sb.from("breeding_events").select("*").eq("cow_id", cow.c.id).gte("event_on", addDays(date, -400)).order("event_on");
      const services = ((evs ?? []) as BreedingEvent[]).filter((e) => e.kind !== "preg_check");

      if (r.type === "calving") {
        const sc = sireCheck(date, services.filter((s) => s.event_on < date), sires);
        let sire_id = sc.sire_id;
        if (r.sire || r.sire_id) {
          const named = await findSire(sb, sires, r.sire, r.sire_id);
          if ("error" in named) throw new Error(named.error);
          if (sc.sire_id && named.id !== sc.sire_id) warn.push(`Breeding records point to ${sireName(sc.sire_id)}; you said ${named.name}. Using ${named.name}.`);
          sire_id = named.id; if (named.guess) guessed.sire = named.guess;
        } else if (sire_id) guessed.sire = sc.note;
        if (!r.calf_sex) guessed.sex = "Not said";
        if (r.calving_ease == null) guessed.ease = "Not said; assumed no help (1)";
        const row = {
          dam_id: cow.c.id, born_on: date, calf_tag: r.calf_tag?.trim() || null, sex: r.calf_sex ?? null, birth_wt: r.birth_wt ?? null, calving_ease: r.calving_ease ?? 1,
          twin: !!r.twin, dead: !!r.dead, sire_id, breeding_event_id: sc.service?.id ?? null, sire_check: r.sire || r.sire_id ? "sure" : sc.check, sire_note: sc.note, notes: r.notes ?? null,
        };
        if (sc.check === "check" && !r.sire) warn.push(sc.note);
        if (r.birth_wt != null && (r.birth_wt < 30 || r.birth_wt > 150)) warn.push("AAA only takes birth weights between 30 and 150 lb.");
        out.push({ table: "calvings", row: { ...row, guesses: guessed }, shown: {
          id: "", type: "calving", guessed: Object.keys(guessed).map(lbl), warn: warn.join(" ") || undefined,
          cells: [["Cow", cowLabel], ["Born", day(date, true)], ["Calf tag", row.calf_tag ?? "—"], ["Sex", row.sex ? cap(row.sex) : "—"], ["Birth wt", row.birth_wt ? `${row.birth_wt} lb` : "—"],
            ["Calving ease", ["", "No help", "Some help", "Pulled", "C-section", "Backwards/abnormal"][row.calving_ease] ?? "—"], ["Sire", sireName(sire_id) + (row.sire_check === "check" ? " (DNA check)" : "")], ...(row.dead ? [["Calf", "Dead"] as [string, string]] : [])],
        } });
        continue;
      }

      if (r.type === "preg_check") {
        const open = !!r.open || r.days_preg === 0;
        if (!open && (r.days_preg == null || r.days_preg < 20 || r.days_preg > 290)) throw new Error(`Days pregnant for ${cow.c.tattoo} should be between 20 and 290 (got ${r.days_preg ?? "none"}). Say "open" if she's open.`);
        const est = open ? null : addDays(date, -(r.days_preg as number));
        const pick = open ? null : attributeCheck({ est_bred_on: est, sire_id: null }, services.filter((s) => s.event_on <= date), sires);
        let sire_id = pick?.sire_id ?? null;
        if (r.sire || r.sire_id) { const n = await findSire(sb, sires, r.sire, r.sire_id); if ("error" in n) throw new Error(n.error); sire_id = n.id; }
        else if (pick && sire_id) guessed.sire = `Likely ${sireName(sire_id)}: ${pick.how}`;
        const due = est ? (pick?.service?.kind === "ai" ? addDays(pick.service.event_on, sires.get(pick.service.sire_id ?? "")?.gestation_days ?? DEFAULT_GESTATION) : addDays(est, sires.get(sire_id ?? "")?.gestation_days ?? DEFAULT_GESTATION)) : null;
        if (due) guessed.due = pick?.service?.kind === "ai" ? "From the AI date" : `From ${r.days_preg} days along`;
        const s = due ? seasonOf(due) : seasonOf(addDays(date, 200));
        const row = {
          cow_id: cow.c.id, kind: "preg_check", event_on: date, days_preg: open ? null : r.days_preg, result: open ? "open" : "bred", est_bred_on: est, sire_id, due_on: due,
          season: s.season, breeding_year: s.breedingYear, notes: r.notes ?? null,
        };
        out.push({ table: "breeding_events", row: { ...row, guesses: guessed }, shown: {
          id: "", type: "preg_check", guessed: Object.keys(guessed).map(lbl), warn: warn.join(" ") || undefined,
          cells: [["Cow", cowLabel], ["Checked", day(date, true)], ["Result", open ? "Open" : `Bred, ${r.days_preg} days`], ["Bred about", est ? day(est, true) : "—"], ["Sire", sireName(sire_id)], ["Due", due ? day(due, true) : "—"]],
        } });
        continue;
      }

      // AI or natural service
      let pasture_id: string | null = r.pasture_id ?? null;
      if (!pasture_id && r.pasture) {
        const p = matchPasture(pastures, r.pasture);
        if (!p) throw new Error(`I couldn't find a pasture called "${r.pasture}".`);
        pasture_id = p.id;
      }
      if (!pasture_id && r.type === "natural" && cow.c.pasture_id) { pasture_id = cow.c.pasture_id; guessed.pasture = "Where the app shows her"; }
      if (pasture_id && cow.c.pasture_id && pasture_id !== cow.c.pasture_id) warn.push(`The app had her on ${pastureLabel(cow.c.pasture_id)}.`);

      let sire_id: string | null = null;
      const pb = ((pbRows ?? []) as { pasture_id: string; sire_id: string; turned_in: string; turned_out: string | null }[])
        .filter((b) => b.pasture_id === pasture_id && b.turned_in <= date && (!b.turned_out || b.turned_out >= date));
      if (r.sire || r.sire_id) {
        const n = await findSire(sb, sires, r.sire, r.sire_id);
        if ("error" in n) throw new Error(n.error);
        sire_id = n.id; if (n.guess) guessed.sire = n.guess;
        if (r.type === "natural" && pb.length && !pb.some((b) => b.sire_id === n.id))
          warn.push(`The app shows ${pb.map((b) => sireName(b.sire_id)).join(" and ")} in ${pastureLabel(pasture_id)}, not ${n.name}. Is that right? (Using ${n.name}.)`);
        if (r.type === "natural" && !pb.length && pasture_id) warn.push(`No bull is listed in ${pastureLabel(pasture_id)}. Want me to put ${n.name} in there?`);
      } else if (r.type === "natural") {
        if (pb.length === 1) { sire_id = pb[0].sire_id; guessed.sire = `The bull in ${pastureLabel(pasture_id)}`; }
        else if (pb.length > 1) { sire_id = pb[0].sire_id; guessed.sire = `More than one bull in ${pastureLabel(pasture_id)}; picked ${sireName(pb[0].sire_id)}`; }
        else throw new Error(`Which bull bred ${cow.c.tattoo}? No bull is listed in ${pasture_id ? pastureLabel(pasture_id) : "her pasture"}.`);
      } else throw new Error(`Which bull was ${cow.c.tattoo} AI'd to?`);

      const sire = sires.get(sire_id!)!;
      const due = addDays(date, sire?.gestation_days ?? DEFAULT_GESTATION);
      const s = seasonOf(due);
      const exp = r.type === "natural" ? pb.find((b) => b.sire_id === sire_id) : undefined;
      const prevAI = services.filter((x) => x.kind === "ai" && x.event_on < date).pop();
      if (prevAI && daysBetween(prevAI.event_on, date) < 40 && r.type !== "ai") guessed.note = `Came back in heat ${daysBetween(prevAI.event_on, date)} days after the AI to ${sireName(prevAI.sire_id)}`;
      const row = {
        cow_id: cow.c.id, kind: r.type, event_on: date, sire_id, pasture_id, exposure_in: exp?.turned_in ?? null, exposure_out: exp?.turned_out ?? null,
        synchronized: r.synchronized ?? null, season: s.season, breeding_year: s.breedingYear, due_on: due, notes: r.notes ?? null,
      };
      out.push({ table: "breeding_events", row: { ...row, guesses: guessed }, shown: {
        id: "", type: r.type, guessed: Object.keys(guessed).map(lbl), warn: warn.join(" ") || undefined,
        cells: [["Cow", cowLabel], [r.type === "ai" ? "AI date" : "Bred", day(date, true)], ["Bull", sireName(sire_id) + (r.type === "ai" ? " (AI)" : "")],
          ["Pasture", pasture_id ? pastureLabel(pasture_id) : "—"], ["Due", day(due, true)], ["Season", `${s.season === "spring" ? "Spring" : "Fall"} ${s.calvingYear}`],
          ...(guessed.note ? [["Note", guessed.note] as [string, string]] : [])],
      } });
    } catch (e) {
      problems.push({ input: r, error: e instanceof Error ? e.message : String(e) });
    }
  }
  void opts;
  return { prepared: out, problems };
}

/** Save prepared rows. Voice rows wait for Approve (pending); form rows are confirmed right away. */
export async function saveRecords(sb: SB, prepared: Prepared[], opts: { voice: boolean; said?: string; email: string }) {
  const batch_id = crypto.randomUUID();
  const now = new Date().toISOString();
  const shown: ShownRow[] = [];
  for (const p of prepared) {
    const extra = { batch_id, source: opts.voice ? "voice" : "app", said: opts.said ?? null, created_by: opts.email, status: opts.voice ? "pending" : "confirmed",
      ...(opts.voice ? {} : { confirmed_at: now, confirmed_by: opts.email }) };
    const { data, error } = await sb.from(p.table).insert({ ...p.row, ...extra }).select("id").single();
    if (error) throw new Error(error.message);
    shown.push({ ...p.shown, id: `${p.table}:${data.id}` });
  }
  return { batch_id, rows: shown };
}

/* ---------- lookups ---------- */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const LBL: Record<string, string> = { date: "Date", cow: "Cow", sire: "Sire", pasture: "Pasture", due: "Due", sex: "Sex", ease: "Calving ease", creep: "Creep fed", calf: "Calf", note: "Note" };
const lbl = (k: string) => LBL[k] ?? k;
/** Map a guessed field to every column label it should highlight. */
export const GUESS_COLUMNS: Record<string, string[]> = { Date: ["AI date", "Bred", "Checked", "Born", "Weighed"], Sire: ["Bull", "Sire"], Cow: ["Cow"], Pasture: ["Pasture"], Due: ["Due"], Sex: ["Sex"], "Calving ease": ["Calving ease"], "Creep fed": ["Creep fed"], Calf: ["Calf"], Note: ["Note"] };

async function findCow(sb: SB, r: RecordIn): Promise<{ c: Cow; guess?: string } | { error: string }> {
  const cols = "id,name,tattoo,birth_date,pasture_id,sex,reg_no";
  if (r.cow_id) {
    const { data } = await sb.from("animals").select(cols).eq("id", r.cow_id).maybeSingle();
    return data ? { c: data as Cow } : { error: "No cow with that id." };
  }
  const tag = (r.cow ?? "").trim().replace(/^#/, "");
  if (!tag) return { error: "Which cow? I need her tag." };
  const { data } = await sb.from("animals").select(cols).eq("sex", "female").eq("owner", "HPG").neq("status", "reference").ilike("tattoo", tag).limit(10);
  let rows = (data ?? []) as Cow[];
  if (!rows.length) {
    const { data: d2 } = await sb.from("animals").select(cols).eq("sex", "female").eq("owner", "HPG").neq("status", "reference").ilike("tattoo", `%${tag}%`).limit(10);
    rows = ((d2 ?? []) as Cow[]).filter((c) => norm(c.tattoo ?? "").replace(/[a-z]+$/, "") === norm(tag) || norm(c.tattoo ?? "").startsWith(norm(tag)));
    if (rows.length === 1) return { c: rows[0], guess: `Tag ${tag} matched ${rows[0].tattoo}` };
  }
  if (!rows.length) return { error: `I couldn't find a cow with tag ${tag}.` };
  if (rows.length === 1) return { c: rows[0] };
  // Same tag on more than one female: take the one of breeding age born most recently, and flag it.
  const of = rows.filter((c) => c.birth_date && daysBetween(c.birth_date, todayISO()) > 365).sort((a, b) => (b.birth_date ?? "").localeCompare(a.birth_date ?? ""));
  const pick = of[0] ?? rows[0];
  return { c: pick, guess: `${rows.length} females have tag ${tag}; picked the one born ${pick.birth_date?.slice(0, 4)}` };
}

async function findCalf(sb: SB, r: RecordIn): Promise<{ calving_id: string | null; animal_id: string | null; born: string | null; bw: number | null; label: string; guess?: string } | { error: string }> {
  const since = addDays(todayISO(), -420);
  if (r.calf_id) {
    const { data } = await sb.from("animals").select("id,tattoo,name,birth_date,aaa_profile").eq("id", r.calf_id).maybeSingle();
    if (data) return { calving_id: null, animal_id: data.id, born: data.birth_date, bw: num((data.aaa_profile as Record<string, unknown> | null)?.["Birth Wt"]), label: data.tattoo ?? data.name ?? "calf" };
  }
  const tag = (r.calf ?? "").trim();
  if (tag) {
    const { data: cv } = await sb.from("calvings").select("id,born_on,birth_wt,calf_tag,calf_animal_id").ilike("calf_tag", tag).gte("born_on", since).limit(3);
    if (cv?.length === 1) return { calving_id: cv[0].id, animal_id: cv[0].calf_animal_id, born: cv[0].born_on, bw: cv[0].birth_wt, label: `Calf ${cv[0].calf_tag}` };
    const { data: an } = await sb.from("animals").select("id,tattoo,name,birth_date,aaa_profile").eq("owner", "HPG").ilike("tattoo", tag).gte("birth_date", since).limit(3);
    if (an?.length === 1) return { calving_id: null, animal_id: an[0].id, born: an[0].birth_date, bw: num((an[0].aaa_profile as Record<string, unknown> | null)?.["Birth Wt"]), label: `${an[0].tattoo}${an[0].name ? ` · ${an[0].name.replace(/^High ?Point /i, "")}` : ""}` };
    if ((cv?.length ?? 0) + (an?.length ?? 0) > 1) return { error: `More than one calf has tag ${tag}. Which cow is she out of?` };
    if (!r.cow && !r.cow_id) return { error: `I couldn't find a calf with tag ${tag}.` };
  }
  // By the mother: her latest calf.
  const cow = await findCow(sb, r);
  if ("error" in cow) return cow;
  const { data: cv } = await sb.from("calvings").select("id,born_on,birth_wt,calf_tag,calf_animal_id").eq("dam_id", cow.c.id).gte("born_on", since).order("born_on", { ascending: false }).limit(1);
  if (cv?.[0]) return { calving_id: cv[0].id, animal_id: cv[0].calf_animal_id, born: cv[0].born_on, bw: cv[0].birth_wt, label: `${cv[0].calf_tag ?? "Calf"} (out of ${cow.c.tattoo})`, guess: tag ? undefined : `Her calf born ${day(cv[0].born_on)}` };
  const { data: an } = await sb.from("animals").select("id,tattoo,name,birth_date,aaa_profile").eq("dam_id", cow.c.id).gte("birth_date", since).order("birth_date", { ascending: false }).limit(1);
  if (an?.[0]) return { calving_id: null, animal_id: an[0].id, born: an[0].birth_date, bw: num((an[0].aaa_profile as Record<string, unknown> | null)?.["Birth Wt"]), label: `${an[0].tattoo} (out of ${cow.c.tattoo})`, guess: `Her calf born ${day(an[0].birth_date)}` };
  return { error: `I couldn't find a calf out of ${cow.c.tattoo} born in the last year.` };
}
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

/** Find a bull by name: the breeding sire list first, then any bull in the database (added to the list). */
async function findSire(sb: SB, sires: Map<string, Sire>, name?: string, id?: string): Promise<{ id: string; name: string; guess?: string } | { error: string }> {
  if (id && sires.has(id)) return { id, name: sires.get(id)!.name };
  const q = (name ?? "").trim();
  if (!q) return { error: "Which bull?" };
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const score = (s: string) => { const n = s.toLowerCase(); return words.filter((w) => n.includes(w)).length / words.length; };
  const list = [...sires.values()].map((s) => ({ s, sc: Math.max(score(s.name), s.reg_no === q ? 1 : 0, s.tag && norm(s.tag) === norm(q) ? 1 : 0) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc || Number(b.s.active) - Number(a.s.active));
  if (list[0]?.sc === 1 && (list.length === 1 || list[1].sc < 1)) return { id: list[0].s.id, name: list[0].s.name };
  if (list[0]?.sc === 1) return { id: list[0].s.id, name: list[0].s.name, guess: `More than one bull matches "${q}"; picked ${list[0].s.name}` };
  // Not on the list yet: look through every bull in the database.
  let qb = sb.from("animals").select("id,name,reg_no,association,tattoo,owner").eq("sex", "bull");
  words.forEach((w) => { qb = qb.ilike("name", `%${w}%`); });
  const { data } = await qb.limit(5);
  const hits = (data ?? []) as { id: string; name: string; reg_no: string | null; association: string | null; tattoo: string | null; owner: string | null }[];
  if (hits.length) {
    const h = hits[0];
    const { data: made, error } = await sb.from("breeding_sires").insert({ animal_id: h.id, name: h.name, reg_no: h.reg_no, assn: (h.association ?? "AAA").trim() || "AAA", kind: h.owner === "HPG" ? "herd" : "ai" }).select("*").single();
    if (error || !made) return { error: error?.message ?? "Couldn't add that bull." };
    sires.set(made.id, made as Sire);
    return { id: made.id, name: made.name, guess: hits.length > 1 ? `Found ${hits.length} bulls matching "${q}"; picked ${h.name}` : `Added ${h.name} to the bull list` };
  }
  if (list[0] && list[0].sc >= 0.5) return { id: list[0].s.id, name: list[0].s.name, guess: `Closest match to "${q}"` };
  // Brand new bull: add him by name; his registration number is needed before the AAA upload.
  const { data: made, error } = await sb.from("breeding_sires").insert({ name: titleCase(q), kind: "ai", notes: "Added by voice. Needs a registration number for AAA." }).select("*").single();
  if (error || !made) return { error: error?.message ?? "Couldn't add that bull." };
  sires.set(made.id, made as Sire);
  return { id: made.id, name: made.name, guess: `New bull "${made.name}": add his registration number on the Breeding page` };
}
const titleCase = (s: string) => s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());

function matchPasture(ps: { id: string; name: string; land_tracts: { name: string } | null }[], q: string) {
  const t = q.toLowerCase().replace(/\b(the|pasture|at|farm)\b/g, " ").split(/\s+/).filter(Boolean);
  const scored = ps.map((p) => { const full = `${p.land_tracts?.name ?? ""} ${p.name}`.toLowerCase(); return { p, s: t.filter((w) => full.includes(w)).length + (p.name.toLowerCase() === q.toLowerCase() ? 5 : 0) }; })
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored[0]?.p ?? null;
}
