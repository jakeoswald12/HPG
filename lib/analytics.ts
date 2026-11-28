"use client";
import { supabase } from "@/lib/supabase/client";
import { loadAll } from "@/lib/animals";
import { TRAIT, TRAITS, type Eval } from "@/lib/traits";

export type HA = {
  id: string; reg_no: string | null; name: string | null; tattoo: string | null; sex: string | null; birth_date: string | null;
  association: string | null; breed: string | null; owner: string | null; status: string | null; aaa_owner_code: string | null;
  sire_id: string | null; dam_id: string | null; sire_label: string | null; dam_label: string | null; eval_as_of: string | null; eval: Eval | null;
  /* derived */ year?: number | null; month?: number | null; herd?: boolean; genomic?: boolean;
};

export async function loadHerd(): Promise<HA[]> {
  const rows = await loadAll<HA>("v_herd_analytics");
  return rows.map((a) => {
    const d = a.birth_date ? new Date(a.birth_date + "T12:00:00") : null;
    const g = a.eval?.perf?.["Genomic Type"];
    return { ...a, year: d ? d.getFullYear() : null, month: d ? d.getMonth() + 1 : null, herd: a.status !== "reference", genomic: !!g && String(g).trim() !== "" };
  });
}

export async function loadSnapshots(ids: string[]) {
  const out: { animal_id: string; as_of: string; data: Eval }[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await supabase().from("evaluations").select("animal_id,as_of,data").in("animal_id", ids.slice(i, i + 150)).order("as_of");
    out.push(...((data ?? []) as typeof out));
  }
  return out;
}

export async function loadBreedRefs() {
  const { data } = await supabase().from("breed_reference").select("category,data,as_of").eq("association", "AAA").order("as_of", { ascending: false });
  const out: Record<string, Record<string, number>> = {};
  for (const r of (data ?? []) as { category: string; data: Record<string, number> }[]) if (!out[r.category]) out[r.category] = r.data;
  return out;
}

/* ---------------- metrics ---------------- */
export type Metric = { id: string; label: string; short: string; group: string; dir: 1 | -1 | 0; decimals: number; trait?: string; kind: "epd" | "pct" | "acc" | "perf" | "birth" };
export const PERF_FIELDS: { key: string; label: string; short: string; decimals: number; dir: 1 | -1 | 0 }[] = [
  { key: "Birth Wt", label: "Actual birth weight (lb)", short: "Birth wt", decimals: 0, dir: -1 },
  { key: "WN Adj WT", label: "Adjusted 205-day weaning weight (lb)", short: "Adj WW", decimals: 0, dir: 1 },
  { key: "WN Ratio", label: "Weaning ratio (within contemporary group)", short: "WW ratio", decimals: 0, dir: 1 },
  { key: "YR Adj WT", label: "Adjusted 365-day yearling weight (lb)", short: "Adj YW", decimals: 0, dir: 1 },
  { key: "YR Ratio", label: "Yearling ratio", short: "YW ratio", decimals: 0, dir: 1 },
  { key: "YR Adj SC", label: "Adjusted yearling scrotal (cm)", short: "Adj SC", decimals: 1, dir: 1 },
  { key: "YR Adj HT", label: "Adjusted yearling hip height (in)", short: "Adj YH", decimals: 1, dir: 0 },
  { key: "USND Adj PCT IMF", label: "Ultrasound adjusted %IMF", short: "Scan IMF", decimals: 2, dir: 1 },
  { key: "USND Adj Ribeye", label: "Ultrasound adjusted ribeye (sq in)", short: "Scan REA", decimals: 2, dir: 1 },
  { key: "USND Adj Rib Fat", label: "Ultrasound adjusted rib fat (in)", short: "Scan fat", decimals: 2, dir: 0 },
  { key: "USND Actual Scan Wt", label: "Scan weight (lb)", short: "Scan wt", decimals: 0, dir: 1 },
  { key: "WN Docility", label: "Weaning docility score", short: "Doc score", decimals: 0, dir: -1 },
];
export const METRICS: Metric[] = [
  ...TRAITS.map((t) => ({ id: `epd:${t.key}`, label: `${t.key} EPD — ${t.label}`, short: t.key, group: t.group, dir: t.dir, decimals: t.decimals, trait: t.key, kind: "epd" as const })),
  ...TRAITS.map((t) => ({ id: `pct:${t.key}`, label: `${t.key} breed standing (% of breed beaten)`, short: `${t.key} standing`, group: "Breed standing", dir: 1 as const, decimals: 0, trait: t.key, kind: "pct" as const })),
  ...TRAITS.filter((t) => !t.key.startsWith("$")).map((t) => ({ id: `acc:${t.key}`, label: `${t.key} accuracy`, short: `${t.key} acc`, group: "Accuracy", dir: 1 as const, decimals: 2, trait: t.key, kind: "acc" as const })),
  ...PERF_FIELDS.map((p) => ({ id: `perf:${p.key}`, label: p.label, short: p.short, group: "Measured performance", dir: p.dir, decimals: p.decimals, kind: "perf" as const })),
  { id: "birth", label: "Birth date", short: "Born", group: "Animal", dir: 0, decimals: 1, kind: "birth" },
];
export const METRIC = Object.fromEntries(METRICS.map((m) => [m.id, m]));
export const EPD_KEYS = TRAITS.map((t) => t.key);

export function val(a: HA, id: string): number | null {
  const m = METRIC[id]; if (!m) return null;
  const e = a.eval;
  let v: unknown = null;
  if (m.kind === "epd") v = e?.epd?.[m.trait!];
  else if (m.kind === "pct") { const r = e?.pct?.[m.trait!]; v = r == null ? null : 100 - Number(r); } // AAA % rank: 1 = top 1% → "beats 99%"
  else if (m.kind === "acc") v = e?.acc?.[m.trait!];
  else if (m.kind === "perf") v = e?.perf?.[id.slice(5)];
  else if (m.kind === "birth") v = a.birth_date ? a.year! + ((a.month ?? 1) - 1) / 12 : null;
  const n = v == null || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
}
export const fmtM = (id: string, v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const m = METRIC[id]; if (!m) return String(v);
  if (m.kind === "pct") return `${Math.round(v)}%`;
  if (m.kind === "birth") return String(Math.floor(v));
  if (m.kind === "epd" && m.trait?.startsWith("$")) return `${v < -0.5 ? "-" : ""}$${Math.abs(v).toFixed(0)}`;
  const s = v.toFixed(m.decimals);
  return m.kind === "epd" && v > 0 ? `+${s}` : s;
};
export const better = (id: string) => METRIC[id]?.dir === 1 ? "higher is better" : METRIC[id]?.dir === -1 ? "lower is better" : "no single best direction";

export const PRESETS: { key: string; label: string; traits: string[] }[] = [
  { key: "growth", label: "Growth", traits: ["WW", "YW", "RADG", "DMI"] },
  { key: "calving", label: "Calving ease", traits: ["CED", "BW", "CEM"] },
  { key: "maternal", label: "Maternal", traits: ["Milk", "HP", "MW", "Teat", "UDDR"] },
  { key: "carcass", label: "Carcass", traits: ["CW", "Marb", "RE", "Fat"] },
  { key: "dollar", label: "$Values", traits: ["$M", "$W", "$F", "$G", "$B", "$C"] },
  { key: "mgmt", label: "Management & feet", traits: ["Doc", "Claw", "Angle", "HS", "PAP"] },
];

/* ---------------- filters ---------------- */
export type Filters = {
  years: [number, number]; sex: "all" | "bull" | "female"; owner: "all" | "current" | "gone"; assn: "all" | "AAA"; genomic: "any" | "yes" | "no";
  season: "all" | "spring" | "fall"; sires: string[];
};
export const defaultFilters = (minY: number, maxY: number): Filters => ({ years: [minY, maxY], sex: "all", owner: "all", assn: "AAA", genomic: "any", season: "all", sires: [] });
export function applyFilters(rows: HA[], f: Filters) {
  return rows.filter((a) => a.herd && a.year != null && a.year >= f.years[0] && a.year <= f.years[1]
    && (f.sex === "all" || a.sex === f.sex)
    && (f.owner === "all" || (f.owner === "current" ? a.owner === "HPG" : a.owner !== "HPG"))
    && (f.assn === "all" || a.association === f.assn)
    && (f.genomic === "any" || (f.genomic === "yes" ? a.genomic : !a.genomic))
    && (f.season === "all" || (f.season === "spring" ? (a.month ?? 1) <= 6 : (a.month ?? 1) > 6))
    && (!f.sires.length || (a.sire_id != null && f.sires.includes(a.sire_id))));
}

/* ---------------- stats ---------------- */
export const mean = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
export const sdev = (xs: number[]) => { if (xs.length < 2) return NaN; const m = mean(xs); return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); };
export function quantile(xs: number[], p: number) { const s = [...xs].sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * p; const f = Math.floor(i); return s[f] + (s[Math.min(s.length - 1, f + 1)] - s[f]) * (i - f); }
export const median = (xs: number[]) => quantile(xs, 0.5);
export function pearson(xs: number[], ys: number[]) {
  const n = xs.length; if (n < 3) return NaN; const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxy / Math.sqrt(sxx * syy);
}
export function linfit(xs: number[], ys: number[]) {
  const n = xs.length; if (n < 3) return null; const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  if (!sxx) return null; const slope = sxy / sxx; return { slope, intercept: my - slope * mx };
}
/** Squared Mahalanobis distance in 2D — flags points outside the herd's joint distribution. */
export function mahal2(xs: number[], ys: number[]) {
  const mx = mean(xs), my = mean(ys); const n = xs.length;
  let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; a += dx * dx; b += dx * dy; c += dy * dy; }
  a /= n - 1; b /= n - 1; c /= n - 1; const det = a * c - b * b || 1e-12;
  return xs.map((x, i) => { const dx = x - mx, dy = ys[i] - my; return (c * dx * dx - 2 * b * dx * dy + a * dy * dy) / det; });
}
export type YearStat = { year: number; n: number; mean: number; median: number; q1: number; q3: number; p10: number; p90: number; sd: number };
export function byYear(rows: HA[], id: string): YearStat[] {
  const g = new Map<number, number[]>();
  for (const a of rows) { const v = val(a, id); if (v == null || a.year == null) continue; (g.get(a.year) ?? g.set(a.year, []).get(a.year)!).push(v); }
  return [...g.entries()].sort((x, y) => x[0] - y[0]).map(([year, xs]) => ({ year, n: xs.length, mean: mean(xs), median: median(xs), q1: quantile(xs, 0.25), q3: quantile(xs, 0.75), p10: quantile(xs, 0.1), p90: quantile(xs, 0.9), sd: sdev(xs) }));
}
export const label = (a: HA) => a.name || a.tattoo || a.reg_no || "Unnamed";
export const traitLabel = (k: string) => TRAIT[k]?.label ?? k;
