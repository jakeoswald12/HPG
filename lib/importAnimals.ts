import { TRAITS } from "@/lib/traits";

/** Map a spreadsheet header to our field. Works with AAA Login "Custom Animal Report", AAA herd/catalog extracts, ASA exports and hand-made sheets. */
const FIELD_ALIASES: Record<string, string[]> = {
  reg_no: ["reg", "reg no", "reg #", "reg#", "registration", "registration number", "registration no", "aaa reg", "asa reg", "reg number", "animal reg"],
  name: ["name", "animal name", "registered name"],
  tattoo: ["tattoo", "tat", "herd id", "ear tag", "tag", "id", "private herd number", "phn"],
  birth_date: ["birth date", "birthdate", "dob", "date of birth", "bdate", "calved"],
  sex: ["sex", "gender"],
  breed: ["breed", "breed type"],
  sire_reg: ["sire reg", "sire registration", "sire reg no", "sire #", "sire reg #"],
  sire_name: ["sire", "sire name"],
  dam_reg: ["dam reg", "dam registration", "dam reg no", "dam #", "dam reg #"],
  dam_name: ["dam", "dam name"],
  lot: ["lot", "lot #", "lot no", "lot number", "sale lot"],
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9$#%]+/g, " ").trim();

export type Mapping = Record<number, { field?: string; trait?: string; kind?: "epd" | "acc" | "pct" | "perf" }>;

export function autoMap(headers: string[]): Mapping {
  const map: Mapping = {};
  const traitByName = new Map<string, string>();
  for (const t of TRAITS) [t.key, ...(t.aliases ?? [])].forEach((a) => traitByName.set(norm(a), t.key));
  headers.forEach((h, i) => {
    const n = norm(String(h ?? ""));
    if (!n) return;
    for (const [field, al] of Object.entries(FIELD_ALIASES)) if (al.includes(n)) { map[i] = { field }; return; }
    // "CED ACC", "CED Acc", "CED %", "CED %Rank", "CED EPD"
    const m = n.match(/^(\$?[a-z]+)\s*(epd|acc|accuracy|%|% ?rank|pct|percentile|rank)?$/i);
    if (m) {
      const key = traitByName.get(norm(m[1]));
      if (key) {
        const suffix = (m[2] ?? "").toLowerCase();
        map[i] = { trait: key, kind: suffix.startsWith("acc") ? "acc" : /%|pct|perc|rank/.test(suffix) ? "pct" : "epd" };
        return;
      }
    }
    if (/adj|actual|ratio|wt|weight|imf|rea|scan|bse|semen/.test(n)) map[i] = { trait: String(h).trim(), kind: "perf" };
  });
  return map;
}

const toDate = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (us) { const y = us[3].length === 2 ? `20${us[3]}` : us[3]; return `${y}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`; }
  return null;
};
const toNum = (v: unknown) => { if (v == null || v === "") return null; const n = Number(String(v).replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : null; };
const sexWord = (v: unknown) => { const s = String(v ?? "").toLowerCase(); return /^(b|bull|m|male)/.test(s) ? "bull" : /^(c|cow|f|female|h|heifer)/.test(s) ? "female" : /^s/.test(s) ? "steer" : null; };

export function buildRows(headers: string[], data: unknown[][], map: Mapping, defaults: { association: string; breed?: string }) {
  return data.map((row) => {
    const out: Record<string, unknown> = { association: defaults.association, breed: defaults.breed };
    const ev: { epd: Record<string, number>; acc: Record<string, number>; pct: Record<string, number>; perf: Record<string, string | number> } = { epd: {}, acc: {}, pct: {}, perf: {} };
    headers.forEach((_, i) => {
      const m = map[i]; const v = row[i];
      if (!m || v == null || v === "") return;
      if (m.field === "birth_date") out.birth_date = toDate(v);
      else if (m.field === "sex") out.sex = sexWord(v);
      else if (m.field) out[m.field] = String(v).trim();
      else if (m.trait && m.kind === "perf") ev.perf[m.trait] = toNum(v) ?? String(v);
      else if (m.trait && m.kind) { const n = toNum(v); if (n != null) ev[m.kind][m.trait] = n; }
    });
    const hasEval = Object.keys(ev.epd).length + Object.keys(ev.perf).length > 0;
    if (hasEval) out.eval = Object.fromEntries(Object.entries(ev).filter(([, o]) => Object.keys(o).length));
    return out;
  }).filter((r) => r.reg_no || r.name);
}
