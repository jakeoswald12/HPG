/* Breeding, calving and weaning math. Plain functions, used by the pages, the Voice tools and the AAA export.
   Dates are "YYYY-MM-DD" strings throughout (Brian's local day), never Date objects in the data. */

export const DEFAULT_GESTATION = 283;
export const HEAT_FROM = 18, HEAT_TO = 24;        // days after an AI service to watch for her coming back in heat
export const SIRE_WINDOW = 10;                    // a calf born within ±10 days of a service's due date could be from it
export const AI_MATCH_WINDOW = 7;                 // preg check: estimated breeding within ±7 days of an AI date = took to the AI

export type Season = "spring" | "fall";
export type Sire = { id: string; animal_id: string | null; name: string; reg_no: string | null; assn: string; tag: string | null; kind: "ai" | "herd"; gestation_days: number; active: boolean; notes: string | null };
export type PastureBull = { id: string; pasture_id: string; sire_id: string; turned_in: string; turned_out: string | null; notes: string | null };
export type BreedingEvent = {
  id: string; cow_id: string; kind: "ai" | "natural" | "preg_check"; event_on: string; sire_id: string | null; pasture_id: string | null;
  exposure_in: string | null; exposure_out: string | null; days_preg: number | null; result: "bred" | "open" | null; est_bred_on: string | null;
  synchronized: boolean | null; season: Season | null; breeding_year: number | null; due_on: string | null;
  guesses: Record<string, string>; status: "pending" | "confirmed"; batch_id: string | null; source: string; said: string | null; notes: string | null;
  created_by: string | null; created_at: string; aaa_sent_at: string | null;
};
export type Calving = {
  id: string; dam_id: string; born_on: string; calf_tag: string | null; sex: "bull" | "heifer" | "steer" | null; birth_wt: number | null; calving_ease: number | null;
  twin: boolean; dead: boolean; birth_code: string | null; sire_id: string | null; breeding_event_id: string | null; sire_check: "sure" | "likely" | "check" | null;
  sire_note: string | null; calf_animal_id: string | null; group_code: string | null; guesses: Record<string, string>; status: "pending" | "confirmed";
  batch_id: string | null; source: string; said: string | null; notes: string | null; created_at: string; aaa_sent_at: string | null;
};
export type Weaning = {
  id: string; calving_id: string | null; calf_animal_id: string | null; weighed_on: string; weight: number; creep: boolean; group_code: string | null;
  guesses: Record<string, string>; status: "pending" | "confirmed"; batch_id: string | null; source: string; said: string | null; notes: string | null; created_at: string; aaa_sent_at: string | null;
};

/* ---------- dates ---------- */
export const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const ms = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const addDays = (d: string, n: number) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 864e5);
export const isISO = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
/** "2026-09-30" → "Sep 30" (adds the year when it isn't this year) */
export function day(d: string | null | undefined, withYear = false) {
  if (!d) return "—";
  const dt = new Date(d + "T12:00:00");
  const y = withYear || dt.getFullYear() !== new Date().getFullYear();
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(y ? { year: "numeric" } : {}) });
}
/** Monday of the week a date falls in. */
export function weekOf(d: string) { const dow = (new Date(ms(d)).getUTCDay() + 6) % 7; return addDays(d, -dow); }

/* ---------- seasons ----------
   A breeding belongs to the calving season it produces: calves due Jan–Jun = spring, Jul–Dec = fall.
   The breeding year is the year before the calving year (spring 2027 calves were bred in 2026; so were most
   fall 2027 calves, bred Nov–Dec 2026). This is the YEAR column on the AAA breeding sheet. */
export function seasonOf(due: string): { season: Season; calvingYear: number; breedingYear: number } {
  const m = +due.slice(5, 7), y = +due.slice(0, 4);
  return { season: m <= 6 ? "spring" : "fall", calvingYear: y, breedingYear: y - 1 };
}
export const seasonKey = (s: Season, calvingYear: number) => `${s}-${calvingYear}`;
export const seasonLabel = (key: string) => { const [s, y] = key.split("-"); return `${s === "spring" ? "Spring" : "Fall"} ${y} calving`; };
export function parseSeasonKey(key: string): { season: Season; calvingYear: number } { const [s, y] = key.split("-"); return { season: s as Season, calvingYear: +y }; }
/** The calving season a calf born on this date belongs to. */
export const calvingSeasonKey = (born: string) => { const s = seasonOf(born); return seasonKey(s.season, s.calvingYear); };
/** Season we're breeding for right now: May–Sep → next spring's calves; Oct–Apr → next fall's calves. */
export function currentBreedingSeason(today = todayISO()): string {
  const m = +today.slice(5, 7), y = +today.slice(0, 4);
  if (m >= 5 && m <= 9) return seasonKey("spring", y + 1);
  return seasonKey("fall", m >= 10 ? y + 1 : y);
}
/** Season being calved right now (or next up): Jan–Jun spring this year, Jul–Dec fall this year. */
export function currentCalvingSeason(today = todayISO()): string { return calvingSeasonKey(today); }
/** Calving window for a season, used to list who's due when. */
export function seasonRange(key: string): [string, string] {
  const { season, calvingYear } = parseSeasonKey(key);
  return season === "spring" ? [`${calvingYear}-01-01`, `${calvingYear}-06-30`] : [`${calvingYear}-07-01`, `${calvingYear}-12-31`];
}

/* ---------- services and due dates ---------- */
export const gestationOf = (sireId: string | null | undefined, sires: Map<string, Sire>) => (sireId && sires.get(sireId)?.gestation_days) || DEFAULT_GESTATION;
/** The date a service most likely happened: AI date, the day she was seen bred, or (pasture exposure with no sighting) the middle of the exposure. */
export function serviceDate(e: Pick<BreedingEvent, "kind" | "event_on" | "exposure_in" | "exposure_out" | "est_bred_on">): string {
  if (e.kind === "preg_check") return e.est_bred_on ?? e.event_on;
  return e.event_on;
}
export function dueFrom(bred: string, sireId: string | null, sires: Map<string, Sire>) { return addDays(bred, gestationOf(sireId, sires)); }

export type CowSeason = {
  cow_id: string; season: string;
  services: BreedingEvent[];          // AI + natural, oldest first
  checks: BreedingEvent[];            // preg checks, oldest first
  calving: Calving | null;
  /** best current answer: */
  state: "open" | "bred" | "confirmed" | "exposed" | "calved" | "none";
  likelySire: string | null;          // breeding_sires id
  likelyService: BreedingEvent | null;
  due: string | null;
  dueNote: string | null;             // e.g. "from 60-day preg check"
  pending: boolean;                   // has records waiting for Brian's OK
};

/** Work out where a cow stands for one calving season from her records. */
export function cowSeason(cowId: string, key: string, events: BreedingEvent[], calvings: Calving[], sires: Map<string, Sire>): CowSeason {
  const mine = events.filter((e) => e.cow_id === cowId && eventSeasonKey(e, sires) === key);
  const services = mine.filter((e) => e.kind !== "preg_check").sort((a, b) => a.event_on.localeCompare(b.event_on));
  const checks = mine.filter((e) => e.kind === "preg_check").sort((a, b) => a.event_on.localeCompare(b.event_on));
  const [from, to] = seasonRange(key);
  const calving = calvings.filter((c) => c.dam_id === cowId && c.born_on >= from && c.born_on <= to).sort((a, b) => a.born_on.localeCompare(b.born_on))[0] ?? null;
  const pending = mine.some((e) => e.status === "pending") || calving?.status === "pending";
  const lastCheck = checks[checks.length - 1] ?? null;
  const base = { cow_id: cowId, season: key, services, checks, calving, pending };
  if (calving) {
    const svc = calving.breeding_event_id ? services.find((s) => s.id === calving.breeding_event_id) ?? null : null;
    return { ...base, state: "calved", likelySire: calving.sire_id, likelyService: svc, due: svc?.due_on ?? null, dueNote: null };
  }
  if (lastCheck?.result === "open") return { ...base, state: "open", likelySire: null, likelyService: null, due: null, dueNote: `Open at preg check ${day(lastCheck.event_on)}` };
  if (lastCheck?.result === "bred") {
    const pick = attributeCheck(lastCheck, services, sires);
    const sire = pick.service?.sire_id ?? lastCheck.sire_id ?? pick.sire_id;
    const est = lastCheck.est_bred_on;
    const due = pick.service?.kind === "ai" ? dueFrom(pick.service.event_on, sire, sires) : est ? dueFrom(est, sire, sires) : lastCheck.due_on;
    return { ...base, state: "confirmed", likelySire: sire, likelyService: pick.service, due, dueNote: lastCheck.days_preg != null ? `${pick.service?.kind === "ai" ? "AI date, checked" : "From"} ${lastCheck.days_preg}-day preg check` : "Preg checked bred" };
  }
  const last = services[services.length - 1] ?? null;
  if (!last) return { ...base, state: "none", likelySire: null, likelyService: null, due: null, dueNote: null };
  return { ...base, state: last.kind === "natural" && last.exposure_in && last.event_on === last.exposure_in ? "exposed" : "bred",
    likelySire: last.sire_id, likelyService: last, due: last.due_on ?? dueFrom(last.event_on, last.sire_id, sires), dueNote: services.length > 1 ? "Last service" : null };
}

/** Which season a breeding record counts toward: its stored season, or worked out from its due date. */
export function eventSeasonKey(e: BreedingEvent, sires: Map<string, Sire>) {
  if (e.season && e.breeding_year) return seasonKey(e.season, e.breeding_year + 1);
  const due = e.due_on ?? dueFrom(serviceDate(e), e.sire_id, sires);
  const s = seasonOf(due);
  return seasonKey(s.season, s.calvingYear);
}

/** Preg check → which service she most likely took to. AI within ±7 days of the estimated date wins; otherwise the pasture bull. */
export function attributeCheck(check: Pick<BreedingEvent, "est_bred_on" | "sire_id">, services: BreedingEvent[], sires: Map<string, Sire>): { service: BreedingEvent | null; sire_id: string | null; how: string } {
  void sires;
  const est = check.est_bred_on;
  if (!est) { const l = services[services.length - 1] ?? null; return { service: l, sire_id: l?.sire_id ?? check.sire_id, how: "last service" }; }
  const ai = services.filter((s) => s.kind === "ai").map((s) => ({ s, d: Math.abs(daysBetween(s.event_on, est)) })).sort((a, b) => a.d - b.d)[0];
  if (ai && ai.d <= AI_MATCH_WINDOW) return { service: ai.s, sire_id: ai.s.sire_id, how: `AI on ${day(ai.s.event_on)} (${ai.d} day${ai.d === 1 ? "" : "s"} off the preg check estimate)` };
  const nat = services.filter((s) => s.kind === "natural").map((s) => {
    const inn = s.exposure_in ?? s.event_on, out = s.exposure_out ?? "9999-12-31";
    const covers = est >= addDays(inn, -3) && est <= out;
    return { s, covers, d: Math.abs(daysBetween(s.event_on, est)) };
  }).sort((a, b) => Number(b.covers) - Number(a.covers) || a.d - b.d)[0];
  if (nat) return { service: nat.s, sire_id: nat.s.sire_id, how: nat.covers ? "pasture bull (she didn't take to the AI)" : "closest pasture breeding" };
  if (ai) return { service: ai.s, sire_id: ai.s.sire_id, how: `AI on ${day(ai.s.event_on)}, but ${ai.d} days off the preg check estimate` };
  return { service: null, sire_id: check.sire_id, how: "no service on record" };
}

/** Calf born → who's the sire. Sure when one service fits the birth date; "check" (DNA parentage) when two different sires fit or none do. */
export function sireCheck(born: string, services: BreedingEvent[], sires: Map<string, Sire>): { sire_id: string | null; service: BreedingEvent | null; check: "sure" | "likely" | "check"; note: string } {
  const fits = services.filter((s) => s.kind !== "preg_check").map((s) => {
    // With the bull but never seen bred: he could have bred her any day he was in, so the whole turn-in → turn-out window fits.
    if (s.kind === "natural" && s.exposure_in && s.event_on === s.exposure_in) {
      const g = gestationOf(s.sire_id, sires);
      const early = addDays(s.exposure_in, g), late = addDays(s.exposure_out ?? born, g);
      const off = born < early ? daysBetween(early, born) : born > late ? daysBetween(late, born) : 0;
      return { s, off };
    }
    const due = s.due_on ?? dueFrom(s.event_on, s.sire_id, sires);
    return { s, off: daysBetween(due, born) };
  });
  const inside = fits.filter((f) => Math.abs(f.off) <= SIRE_WINDOW);
  const name = (id: string | null) => (id ? sires.get(id)?.name ?? "that bull" : "unknown bull");
  const bySire = new Set(inside.map((f) => f.s.sire_id ?? "?"));
  if (inside.length && bySire.size === 1) {
    const best = inside.sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
    return { sire_id: best.s.sire_id, service: best.s, check: Math.abs(best.off) <= 7 ? "sure" : "likely", note: best.off === 0 ? `Right on time for ${name(best.s.sire_id)}` : `Born ${Math.abs(best.off)} day${Math.abs(best.off) === 1 ? "" : "s"} ${best.off < 0 ? "early" : "late"} for ${name(best.s.sire_id)}` };
  }
  if (bySire.size > 1) {
    const best = inside.sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
    return { sire_id: best.s.sire_id, service: best.s, check: "check", note: `Could be ${[...new Set(inside.map((f) => name(f.s.sire_id)))].join(" or ")}. DNA parentage test recommended.` };
  }
  if (fits.length) {
    const best = fits.sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
    return { sire_id: best.s.sire_id, service: best.s, check: "check", note: `Born ${Math.abs(best.off)} days ${best.off < 0 ? "before" : "after"} the due date for ${name(best.s.sire_id)}. Doesn't fit any service; DNA test it.` };
  }
  return { sire_id: null, service: null, check: "check", note: "No breeding on record for this cow. DNA test to confirm the sire." };
}

/** Cows to watch for heat: AI'd 18–24 days ago with nothing since. */
export function heatWatch(events: BreedingEvent[], today = todayISO()) {
  const byCow = new Map<string, BreedingEvent[]>();
  events.forEach((e) => byCow.set(e.cow_id, [...(byCow.get(e.cow_id) ?? []), e]));
  const out: { cow_id: string; ai: BreedingEvent; day: number; window: [string, string] }[] = [];
  byCow.forEach((list) => {
    const sorted = list.sort((a, b) => a.event_on.localeCompare(b.event_on));
    const last = sorted[sorted.length - 1];
    if (last.kind !== "ai") return;
    const d = daysBetween(last.event_on, today);
    if (d >= HEAT_FROM - 2 && d <= HEAT_TO) out.push({ cow_id: last.cow_id, ai: last, day: d, window: [addDays(last.event_on, HEAT_FROM), addDays(last.event_on, HEAT_TO)] });
  });
  return out.sort((a, b) => b.day - a.day);
}

/** Age in days → adjusted 205-day weaning weight (BIF formula, no age-of-dam adjustment). */
export function adj205(weight: number, birthWt: number | null, ageDays: number) {
  if (ageDays <= 0) return null;
  const bw = birthWt ?? 75;
  return Math.round(((weight - bw) / ageDays) * 205 + bw);
}
export const WEAN_MIN_DAYS = 120, WEAN_MAX_DAYS = 280; // AAA accepts weaning weights at 120–280 days of age

export const KIND_LABEL: Record<string, string> = { ai: "AI", natural: "Pasture", preg_check: "Preg check" };
export const STATE_LABEL: Record<CowSeason["state"], string> = { none: "No record", exposed: "With bull", bred: "Bred", confirmed: "Confirmed bred", open: "Open", calved: "Calved" };
