import JSZip from "jszip";
import type { serverSupabase } from "@/lib/supabase/server";
import { DEFAULT_GESTATION, seasonRange, todayISO, type BreedingEvent, type Calving, type Sire, type Weaning } from "@/lib/repro";

/* AAA bulk-upload files, filled into AAA's own spreadsheets (saved from AAA Login in aaa_templates):
   - breeding:        br_1118799.xlsx  (AAA's "All eligible dams" file for our herd, falling back to the blank sample)
   - calving/weaning: AAA's calving & weaning sample
   Rows 1–2 (title + column headers), column widths, styles, dropdowns and hidden code sheets stay exactly as AAA
   made them. Data goes in from row 3, written the way AAA's own file writes it: numbers as numbers, dates and
   tags as MM/DD/YY / text. AAA rules: never add, move or delete columns; leave unused ones blank. */

type SB = Awaited<ReturnType<typeof serverSupabase>>;
export const MEMBER = "1118799";
export const FILE_NAMES = { breeding: `br_${MEMBER}.xlsx`, calving_weaning: `bw_${MEMBER}.xlsx` } as const;

type Cell = string | number | null | undefined;
type Row = Record<string, Cell>;
export type Problem = { who: string; issue: string; fix?: string; href?: string };

const mmddyy = (d: string | null | undefined) => (d ? `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(2, 4)}` : null);
const asNum = (s: string | null | undefined) => (s && /^\d+$/.test(s.trim()) ? Number(s.trim()) : s?.trim() || null);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ---------- workbook surgery ---------- */
const colNum = (c: string) => c.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

async function loadTemplate(sb: SB, kinds: string[]) {
  for (const k of kinds) {
    const { data } = await sb.from("aaa_templates").select("kind,b64,fetched_at").eq("kind", k).maybeSingle();
    if (data?.b64) return { kind: k, zip: await JSZip.loadAsync(Buffer.from(data.b64, "base64")), fetched_at: data.fetched_at as string };
  }
  throw new Error("AAA's spreadsheet isn't saved in the app yet. Open AAA Login → Submit Data → Spreadsheet once so it can be fetched.");
}

async function sharedStrings(zip: JSZip) {
  const x = (await zip.file("xl/sharedStrings.xml")?.async("string")) ?? "";
  return [...x.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(""));
}

/** Rows already in the template (from row 3), as {col: value} with shared strings resolved. */
async function templateRows(zip: JSZip): Promise<Row[]> {
  const ss = await sharedStrings(zip);
  const x = (await zip.file("xl/worksheets/sheet1.xml")!.async("string"));
  const out: Row[] = [];
  for (const m of x.matchAll(/<row [^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    if (+m[1] < 3) continue;
    const r: Row = {};
    for (const c of m[2].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = (c[3] ?? "").match(/<v>([^<]*)<\/v>/)?.[1] ?? (c[3] ?? "").match(/<t[^>]*>([^<]*)<\/t>/)?.[1];
      if (v == null) continue;
      r[c[1]] = /t="s"/.test(c[2]) ? ss[+v] : /t="(inlineStr|str)"/.test(c[2]) ? v : Number(v);
    }
    out.push(r);
  }
  return out;
}

/** Replace every data row (row 3 down) with `rows`. Each cell takes its column's style from the template. */
export async function fill(zip: JSZip, rows: Row[], setCells: { ref: string; value: number | string }[] = []) {
  const path = "xl/worksheets/sheet1.xml";
  let x = await zip.file(path)!.async("string");
  const colStyle = new Map<number, string>();
  for (const m of x.matchAll(/<col [^>]*min="(\d+)"[^>]*max="(\d+)"[^>]*?(?:style="(\d+)")?[^>]*\/>/g)) {
    const st = m[0].match(/style="(\d+)"/)?.[1];
    if (st) for (let i = +m[1]; i <= +m[2]; i++) colStyle.set(i, st);
  }
  const start = x.indexOf("<sheetData>") + "<sheetData>".length, end = x.indexOf("</sheetData>");
  const keep = [...x.slice(start, end).matchAll(/<row [^>]*r="(\d+)"[^>]*(?:\/>|>[\s\S]*?<\/row>)/g)].filter((m) => +m[1] <= 2).map((m) => m[0]);
  for (const cc of setCells) {
    keep[0] = keep[0].replace(new RegExp(`<c r="${cc.ref}"([^>]*?)(?:/>|>[\\s\\S]*?</c>)`), (_all, attrs: string) => {
      const a = attrs.replace(/ t="\w+"/, "");
      return typeof cc.value === "number" ? `<c r="${cc.ref}"${a}><v>${cc.value}</v></c>` : `<c r="${cc.ref}"${a} t="inlineStr"><is><t>${esc(cc.value)}</t></is></c>`;
    });
  }
  let maxCol = 1;
  const body = rows.map((r, i) => {
    const rn = i + 3;
    const cells = Object.entries(r).filter(([, v]) => v != null && v !== "").sort((a, b) => colNum(a[0]) - colNum(b[0])).map(([c, v]) => {
      const n = colNum(c); maxCol = Math.max(maxCol, n);
      const s = colStyle.get(n); const st = s ? ` s="${s}"` : "";
      return typeof v === "number" ? `<c r="${c}${rn}"${st}><v>${v}</v></c>` : `<c r="${c}${rn}"${st} t="inlineStr"><is><t>${esc(String(v))}</t></is></c>`;
    });
    return `<row r="${rn}">${cells.join("")}</row>`;
  });
  x = x.slice(0, start) + keep.join("") + body.join("") + x.slice(end);
  const lastCol = (x.match(/<dimension ref="A1:([A-Z]+)\d+"/)?.[1]) ?? "CO";
  x = x.replace(/<dimension ref="[^"]+"/, `<dimension ref="A1:${lastCol}${Math.max(2, rows.length + 2)}"`);
  // Keep Excel from jumping to an old selection deep in the sheet.
  x = x.replace(/<selection pane="bottomLeft"[^>]*\/>/, '<selection pane="bottomLeft" activeCell="A3" sqref="A3"/>').replace(/topLeftCell="[A-Z]+1"/, 'topLeftCell="A1"');
  zip.file(path, x);
  zip.remove("xl/calcChain.xml");
  const ct = await zip.file("[Content_Types].xml")?.async("string");
  if (ct) zip.file("[Content_Types].xml", ct.replace(/<Override[^>]*calcChain[^>]*\/>/, ""));
  const rels = await zip.file("xl/_rels/workbook.xml.rels")?.async("string");
  if (rels) zip.file("xl/_rels/workbook.xml.rels", rels.replace(/<Relationship[^>]*calcChain[^>]*\/>/, ""));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/* ---------- shared data ---------- */
type Animal = { id: string; name: string | null; tattoo: string | null; reg_no: string | null; association: string | null; birth_date: string | null; sex: string | null; dam_id: string | null; sire_id: string | null; aaa_profile: Record<string, unknown> | null };

async function animalsById(sb: SB, ids: string[]) {
  const m = new Map<string, Animal>();
  const uniq = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < uniq.length; i += 300) {
    const { data } = await sb.from("animals").select("id,name,tattoo,reg_no,association,birth_date,sex,dam_id,sire_id,aaa_profile").in("id", uniq.slice(i, i + 300));
    (data ?? []).forEach((a: Animal) => m.set(a.id, a));
  }
  return m;
}
const assn = (a: string | null | undefined) => (a ?? "AAA").trim() || "AAA";
const cowName = (a?: Animal) => (a ? `${a.tattoo ?? "?"}${a.name ? ` (${a.name})` : ""}` : "Unknown cow");

/* ---------- breeding ---------- */
export type BreedingPlan = { rows: Row[]; problems: Problem[]; eventIds: string[]; cows: number; seasonKey: string };

export async function planBreeding(sb: SB, seasonKey: string, includeSent = false): Promise<BreedingPlan> {
  const [season, yr] = seasonKey.split("-"); const breedingYear = +yr - 1;
  let q = sb.from("breeding_events").select("*").eq("status", "confirmed").eq("season", season).eq("breeding_year", breedingYear);
  if (!includeSent) q = q.is("aaa_sent_at", null);
  const { data: evData } = await q;
  const events = (evData ?? []) as BreedingEvent[];
  const { data: sireData } = await sb.from("breeding_sires").select("*");
  const sires = new Map(((sireData ?? []) as Sire[]).map((s) => [s.id, s]));
  const cows = await animalsById(sb, events.map((e) => e.cow_id));
  const sireAnimals = await animalsById(sb, [...sires.values()].map((s) => s.animal_id ?? ""));
  const problems: Problem[] = [];
  const byCow = new Map<string, BreedingEvent[]>();
  events.forEach((e) => byCow.set(e.cow_id, [...(byCow.get(e.cow_id) ?? []), e]));

  const sireCols = (s: Sire | undefined) => {
    const a = s?.animal_id ? sireAnimals.get(s.animal_id) : undefined;
    return { reg: asNum(s?.reg_no ?? a?.reg_no ?? null), assn: assn(s?.assn ?? a?.association), tag: s?.tag ?? null };
  };
  const rows: Row[] = [];
  const used: string[] = [];
  for (const [cowId, list] of byCow) {
    const cow = cows.get(cowId);
    const who = cowName(cow);
    if (!cow) { problems.push({ who, issue: "Cow record is missing." }); continue; }
    if (!cow.tattoo) problems.push({ who, issue: "No tag on her record.", href: `/animals/${cow.id}` });
    if (!cow.birth_date) problems.push({ who, issue: "No birth date on her record (AAA requires it).", href: `/animals/${cow.id}` });
    const r: Row = {
      A: Number(MEMBER), B: season === "spring" ? 1 : 2, C: breedingYear, E: asNum(cow.tattoo), F: asNum(cow.reg_no), G: assn(cow.association), H: mmddyy(cow.birth_date),
    };
    const sorted = [...list].sort((a, b) => a.event_on.localeCompare(b.event_on));
    const ai = sorted.filter((e) => e.kind === "ai");
    const nat = sorted.filter((e) => e.kind === "natural");
    const check = sorted.filter((e) => e.kind === "preg_check").pop();
    if (ai.length > 4) problems.push({ who, issue: `${ai.length} AI services; AAA's sheet holds 4. Only the last 4 go in.` });
    if (nat.length > 3) problems.push({ who, issue: `${nat.length} pasture bulls; AAA's sheet holds 3. Only the last 3 go in.` });
    const aiCols = [["P", "Q", "R", "S", "T"], ["U", "V", "W", "X", "Y"], ["Z", "AA", "AB", "AC", "AD"], ["AE", "AF", "AG", "AH", "AI"]];
    ai.slice(-4).forEach((e, i) => {
      const s = sires.get(e.sire_id ?? ""); const c = sireCols(s);
      if (!c.reg) problems.push({ who, issue: `AI sire ${s?.name ?? "unknown"} has no registration number.`, fix: "Add it in Bulls & sires" });
      const [n, as, tg, dt, sy] = aiCols[i];
      Object.assign(r, { [n]: c.reg, [as]: c.reg ? c.assn : null, [tg]: c.tag, [dt]: mmddyy(e.event_on), [sy]: e.synchronized == null ? 0 : e.synchronized ? 2 : 1 });
    });
    const natCols = [["AJ", "AK", "AL", "AM", "AN", "AO", "AP", "AQ"], ["AR", "AS", "AT", "AU", "AV", "AW", "AX", "AY"], ["AZ", "BA", "BB", "BC", "BD", "BE", "BF", "BG"]];
    // One pasture block per bull: turn-in/out from the pasture record, observe date = the day she was seen bred.
    const bySire = new Map<string, BreedingEvent[]>();
    nat.forEach((e) => bySire.set(e.sire_id ?? "?", [...(bySire.get(e.sire_id ?? "?") ?? []), e]));
    [...bySire.entries()].slice(-3).forEach(([sid, evs], i) => {
      const s = sires.get(sid); const c = sireCols(s);
      if (!c.reg) problems.push({ who, issue: `Pasture bull ${s?.name ?? "unknown"} has no registration number.`, fix: "Add it in Bulls & sires" });
      const first = evs[0];
      const seen = evs.find((e) => !(e.exposure_in && e.event_on === e.exposure_in));
      const inn = first.exposure_in ?? first.event_on;
      const [n, as, tg, di, dout, obs, , sy] = natCols[i];
      Object.assign(r, { [n]: c.reg, [as]: c.reg ? c.assn : null, [tg]: c.tag, [di]: mmddyy(inn), [dout]: mmddyy(first.exposure_out), [obs]: seen ? mmddyy(seen.event_on) : null, [sy]: 0 });
      if (!first.exposure_out) problems.push({ who, issue: `No turn-out date yet for ${s?.name ?? "the bull"}. Fine to send now, or wait until he's pulled.` });
    });
    if (check) {
      r.I = mmddyy(check.event_on);
      if (check.result === "open") r.K = "Y"; else { r.K = "N"; if (check.days_preg) r.J = Math.min(283, check.days_preg); }
    }
    rows.push(r);
    used.push(...list.map((e) => e.id));
  }
  // Keep AAA's own values for cows that are on AAA's dam list (exact tag/assn as AAA has them).
  return { rows: rows.sort((a, b) => String(a.E).localeCompare(String(b.E), undefined, { numeric: true })), problems, eventIds: used, cows: rows.length, seasonKey };
}

export async function buildBreedingFile(sb: SB, plan: BreedingPlan) {
  const t = await loadTemplate(sb, ["breeding_dams", "breeding"]);
  const aaa = await templateRows(t.zip);
  const byReg = new Map(aaa.filter((r) => r.F != null).map((r) => [String(r.F).trim(), r]));
  const rows = plan.rows.map((r) => {
    const a = byReg.get(String(r.F ?? "").trim());
    return a ? { ...r, E: a.E ?? r.E, G: a.G ?? r.G, H: a.H ?? r.H } : r;
  });
  const t0 = todayISO(), stamp = `${t0.slice(5, 7)}/${t0.slice(8, 10)}/${t0.slice(0, 4)}`;
  return fill(t.zip, rows, t.kind === "breeding_dams" ? [{ ref: "Q1", value: rows.length }, { ref: "N1", value: stamp }] : [{ ref: "P1", value: `Total Dams: ${rows.length}` }]);
}

/* ---------- calving & weaning ---------- */
export type CalvingPlan = { rows: Row[]; problems: Problem[]; calvingIds: string[]; weaningIds: string[]; seasonKey: string };

export async function planCalvingWeaning(sb: SB, seasonKey: string, includeSent = false): Promise<CalvingPlan> {
  const [from, to] = seasonRange(seasonKey);
  let cq = sb.from("calvings").select("*").eq("status", "confirmed").gte("born_on", from).lte("born_on", to);
  if (!includeSent) cq = cq.is("aaa_sent_at", null);
  const { data: cData } = await cq;
  const calvings = (cData ?? []) as Calving[];
  // Weanings for calves born in this season (from the calving book, or registered calves).
  const { data: wData } = await sb.from("weanings").select("*").eq("status", "confirmed");
  const allW = ((wData ?? []) as Weaning[]).filter((w) => includeSent || !w.aaa_sent_at);
  const { data: cAll } = await sb.from("calvings").select("*").gte("born_on", from).lte("born_on", to);
  const calvMap = new Map(((cAll ?? []) as Calving[]).map((c) => [c.id, c]));
  const calfAnimals = await animalsById(sb, allW.map((w) => w.calf_animal_id ?? ""));
  const weanings = allW.filter((w) => {
    const born = w.calving_id ? calvMap.get(w.calving_id)?.born_on : calfAnimals.get(w.calf_animal_id ?? "")?.birth_date;
    return born && born >= from && born <= to;
  });
  const { data: sireData } = await sb.from("breeding_sires").select("*");
  const sires = new Map(((sireData ?? []) as Sire[]).map((s) => [s.id, s]));
  const dams = await animalsById(sb, [...calvings.map((c) => c.dam_id), ...weanings.map((w) => calvMap.get(w.calving_id ?? "")?.dam_id ?? calfAnimals.get(w.calf_animal_id ?? "")?.dam_id ?? "")]);
  const sireAnimals = await animalsById(sb, [...[...sires.values()].map((s) => s.animal_id ?? ""), ...[...calfAnimals.values()].map((a) => a.sire_id ?? "")]);
  const problems: Problem[] = [];
  const rows: Row[] = [];
  const done = new Set<string>();

  const sireOf = (sid: string | null) => { const s = sires.get(sid ?? ""); const a = s?.animal_id ? sireAnimals.get(s.animal_id) : undefined; return { name: s?.name ?? a?.name ?? null, reg: asNum(s?.reg_no ?? a?.reg_no ?? null), assn: assn(s?.assn ?? a?.association), tag: s?.tag ?? null }; };
  const damCols = (d?: Animal): Row => ({ A: Number(MEMBER), E: asNum(d?.reg_no ?? null), F: assn(d?.association), G: d?.tattoo ?? null, H: mmddyy(d?.birth_date) });
  const sex = (s: string | null) => (s === "bull" ? "B" : s === "heifer" ? "C" : s === "steer" ? "S" : null);

  for (const c of calvings) {
    const dam = dams.get(c.dam_id); const who = `Calf ${c.calf_tag ?? "(no tag)"} out of ${dam?.tattoo ?? "?"}`;
    const s = sireOf(c.sire_id);
    if (!c.calf_tag) problems.push({ who, issue: "No calf tag (AAA requires one)." });
    if (!c.sex) problems.push({ who, issue: "Calf sex missing (AAA requires it)." });
    if (!s.reg) problems.push({ who, issue: `Sire ${s.name ?? "unknown"} has no registration number (required for weaning records).`, fix: "Add it in Bulls & sires" });
    if (c.sire_check === "check") problems.push({ who, issue: "Sire isn't certain. DNA parentage is recommended before registering." });
    if (c.dead && !c.birth_code) problems.push({ who, issue: "Calf died: pick the birth code on AAA's sheet (dropdown in column AE) before uploading." });
    const w = weanings.find((x) => x.calving_id === c.id);
    rows.push({
      ...damCols(dam), O: s.reg, P: s.reg ? s.assn : null, Q: s.tag, S: c.calf_tag, T: sex(c.sex), U: c.calf_tag, V: mmddyy(c.born_on),
      W: c.birth_wt != null ? Math.round(c.birth_wt) : null, X: c.group_code, Y: c.calving_ease ?? 1, AD: c.twin ? "M" : "0", AE: c.birth_code,
      ...(w ? { Z: mmddyy(w.weighed_on), AA: Math.round(w.weight), AB: w.creep ? "3" : "1", AC: w.group_code } : {}),
    });
    done.add(c.id); if (w) done.add(w.id);
  }
  // Weaning weights on calves that were already registered (birth info is already at AAA).
  for (const w of weanings) {
    if (done.has(w.id)) continue;
    const calv = w.calving_id ? calvMap.get(w.calving_id) : undefined;
    const calf = w.calf_animal_id ? calfAnimals.get(w.calf_animal_id) : undefined;
    const dam = dams.get(calv?.dam_id ?? calf?.dam_id ?? "");
    const who = `Calf ${calv?.calf_tag ?? calf?.tattoo ?? "?"}`;
    const s = calv ? sireOf(calv.sire_id) : (() => { const a = sireAnimals.get(calf?.sire_id ?? ""); return { name: a?.name ?? null, reg: asNum(a?.reg_no ?? null), assn: assn(a?.association), tag: null as string | null }; })();
    if (!s.reg) problems.push({ who, issue: "Sire registration number missing (required for weaning records)." });
    rows.push({
      ...damCols(dam), C: asNum(calf?.reg_no ?? null), D: calf?.reg_no ? assn(calf.association) : null, O: s.reg, P: s.reg ? s.assn : null, Q: s.tag,
      S: calv?.calf_tag ?? calf?.tattoo ?? null, T: sex(calv?.sex ?? (calf?.sex === "female" ? "heifer" : calf?.sex ?? null)), U: calf?.tattoo ?? calv?.calf_tag ?? null,
      V: mmddyy(calv?.born_on ?? calf?.birth_date), W: calv?.birth_wt ?? null,
      Z: mmddyy(w.weighed_on), AA: Math.round(w.weight), AB: w.creep ? "3" : "1", AC: w.group_code,
    });
    done.add(w.id);
  }
  return { rows: rows.sort((a, b) => String(a.S ?? "").localeCompare(String(b.S ?? ""), undefined, { numeric: true })), problems,
    calvingIds: calvings.map((c) => c.id), weaningIds: weanings.map((w) => w.id), seasonKey };
}

export async function buildCalvingFile(sb: SB, plan: CalvingPlan) {
  const t = await loadTemplate(sb, ["calving_weaning"]);
  return fill(t.zip, plan.rows, [{ ref: "K1", value: `Total Dams: ${new Set(plan.rows.map((r) => r.E)).size}` }]);
}

export const breedingDefaults = { gestation: DEFAULT_GESTATION, today: todayISO };
