import { TRAIT, epd, type Eval } from "@/lib/traits";

export type Ranch = { id: string; name: string; match_terms: string[]; top_rank: number | null; avg_bull_price: number | null; price_note: string | null };
export type Sale = { id: string; ranch_id: string | null; name: string; start_date: string; end_date: string | null; city: string | null; state: string | null; book_url: string | null; bull_sale: boolean };
export type Offer = {
  id: string; kind: "pasture" | "ai"; sale_id: string | null; ranch_id: string | null; stud: string | null; lot: string | null; name: string | null; reg_no: string | null;
  breed: string | null; birth_date: string | null; sire_name: string | null; mgs_name: string | null; eval: Eval | null; price: number | null; price_unit: "head" | "straw" | null;
  url: string | null; notes: string | null; imported_at: string;
};

/** Traits offered as filters, in the order a cattleman reads them. */
export const SF_TRAITS = ["CED", "BW", "WW", "YW", "RADG", "DMI", "SC", "Doc", "Claw", "Angle", "HP", "CEM", "Milk", "MW", "CW", "Marb", "RE", "Fat", "$EN", "$M", "$W", "$F", "$G", "$B", "$C"];
export const SF_SHOW = ["CED", "BW", "WW", "YW", "Milk", "Marb", "RE", "$M", "$B"];

/**
 * Breed percentile (1 = top 1%) for an EPD value. Uses the percentile printed with the record when there is one;
 * otherwise reads it off AAA's own percentile ranks on the thousands of animals already loaded in the herd data.
 */
export function percentileTable(evals: (Eval | null | undefined)[]) {
  const pairs: Record<string, [number, number][]> = {};
  for (const e of evals) {
    if (!e?.pct || !e.epd) continue;
    for (const [k, p] of Object.entries(e.pct)) {
      const v = e.epd[k];
      if (v == null || p == null || !Number.isFinite(Number(v))) continue;
      (pairs[k] ??= []).push([Number(v), Number(p)]);
    }
  }
  const tbl: Record<string, [number, number][]> = {};
  for (const [k, ps] of Object.entries(pairs)) {
    if (ps.length < 20) continue;
    ps.sort((a, b) => a[0] - b[0]);
    // Collapse to one median percentile per EPD value so the curve is monotone enough to interpolate.
    const by = new Map<number, number[]>();
    ps.forEach(([v, p]) => by.set(v, [...(by.get(v) ?? []), p]));
    tbl[k] = [...by].map(([v, arr]) => [v, arr.sort((a, b) => a - b)[Math.floor(arr.length / 2)]] as [number, number]);
  }
  return (e: Eval | null | undefined, k: string): number | null => {
    const own = e?.pct?.[k];
    if (own != null && Number.isFinite(Number(own))) return Number(own);
    const v = epd(e, k), t = tbl[k];
    if (v == null || !t?.length) return null;
    if (v <= t[0][0]) return t[0][1];
    if (v >= t[t.length - 1][0]) return t[t.length - 1][1];
    let i = 1; while (t[i][0] < v) i++;
    const [x0, y0] = t[i - 1], [x1, y1] = t[i];
    return Math.max(1, Math.min(100, Math.round(y0 + ((v - x0) / (x1 - x0 || 1)) * (y1 - y0))));
  };
}
export type Pct = ReturnType<typeof percentileTable>;

export type EpdFilter = { on: boolean; top: number; min: string; max: string };
export type Filters = {
  kind: "all" | "pasture" | "ai";
  ranches: string[];
  from: string; to: string;
  priceMin: string; priceMax: string;
  mode: "pct" | "range";
  epds: Record<string, EpdFilter>;
  q: string;
};
export const emptyFilters = (): Filters => {
  const today = new Date(), next = new Date(); next.setFullYear(next.getFullYear() + 1);
  return { kind: "all", ranches: [], from: today.toISOString().slice(0, 10), to: next.toISOString().slice(0, 10), priceMin: "", priceMax: "", mode: "pct", epds: {}, q: "" };
};

export function passesEpds(e: Eval | null, f: Filters, pct: Pct) {
  for (const [k, x] of Object.entries(f.epds)) {
    if (!x.on) continue;
    if (f.mode === "pct") {
      if (x.top >= 100) continue;
      const p = pct(e, k);
      if (p == null || p > x.top) return false;
    } else {
      const v = epd(e, k);
      const lo = x.min === "" ? null : Number(x.min), hi = x.max === "" ? null : Number(x.max);
      if (lo == null && hi == null) continue;
      if (v == null || (lo != null && v < lo) || (hi != null && v > hi)) return false;
    }
  }
  return true;
}
export const dirWord = (k: string) => (TRAIT[k]?.dir === -1 ? "lower is better" : TRAIT[k]?.dir === 1 ? "higher is better" : "no better direction");
