/**
 * Sale-revenue projection, 2027–2030: "keep doing what you're doing" vs. "make the changes in the white papers".
 * Every input below comes from the 2022–2026 sale and herd analysis (see the papers' footnotes).
 *
 * Baseline: 170 bulls (2026 sale size) at $11,870 each (2026 average without the one $130,000 bull),
 * moved only by the cattle market. HPG genetics are assumed to keep pace with the breed, so they
 * hold their place in the market but don't gain on it.
 *
 * Timing: the bulls for the 2027 and 2028 sales are already conceived (fall-born 2026, spring-born 2027),
 * so breeding and culling changes made now first show up in the February 2029 sale.
 */

export const BASE_YEAR = 2026;
export const YEARS = [2027, 2028, 2029, 2030] as const;
export const BASE_BULLS = 170;
export const BASE_PRICE = 11870; // 2026 average per bull without the $130,000 lot
export const ACTUAL_2026 = 2136500;

export type LeverKey = "sires" | "earlier" | "simFall" | "skippers" | "threeYr" | "heifers";

export type Lever = {
  key: LeverKey;
  label: string;
  what: string; // the change, in plain words
  why: string; // the evidence behind the number
  /** % lift on the average price of the whole sale, by sale year (already weighted by the share of bulls affected). */
  pricePct?: Partial<Record<number, number>>;
  /** Flat dollars added per sale year (2026 market), e.g. extra bulls or a premium on specific bulls. */
  dollars?: Partial<Record<number, number>>;
};

const ANGUS = 108 / 170; // Angus share of the 2026 sale
const SPRING = 113 / 170; // spring-born share of the 2026 sale

export const LEVERS: Record<LeverKey, Lever> = {
  sires: {
    key: "sires",
    label: "Use curve-bender AI sires",
    what: "AI to sires about 23 lb higher on YW and 3 points higher on CED than the sires behind the 2026 bulls (they averaged 142 YW, 7 CED). Sons get half of that.",
    why: "Each lb of YW EPD added 0.58% and each point of CED 1.5% to a bull's price, with weight and other traits held equal. Assumes 70% of calves are AI-sired; Angus bulls only.",
    pricePct: { 2029: ANGUS * 6.3, 2030: ANGUS * 6.3 },
  },
  earlier: {
    key: "earlier",
    label: "Tighten spring calving",
    what: "Synchronize and AI early, and shorten the bull exposure, so spring calves that now come after January 20 are born by then.",
    why: "Spring bulls brought about 22% more per extra month of age at the sale. In 2024–26 the late calves would have gained about 8 days on average across all spring bulls.",
    pricePct: { 2029: SPRING * 5.9, 2030: SPRING * 5.9 },
  },
  simFall: {
    key: "simFall",
    label: "Move half the spring SimAngus to fall",
    what: "Shift about 22 of the 44 spring-born SimAngus bulls to fall calving.",
    why: "Fall-born SimAngus averaged about $2,400 more per bull than spring-born SimAngus (2022–26, 2026 dollars).",
    dollars: { 2029: 22 * 2400, 2030: 22 * 2400 },
  },
  skippers: {
    key: "skippers",
    label: "Cull cows that skip a year",
    what: "Replace cows with calving intervals over 450 days (18% of the herd) with heifers that calve every 12 months.",
    why: "About a 5% bigger calf crop: roughly 8 more bulls a sale. They're counted at $8,500 each, the bottom-quarter price, because added bulls sell at the bottom of the order. Heifer development costs aren't counted.",
    dollars: { 2029: 8 * 8500, 2030: 8 * 8500 },
  },
  threeYr: {
    key: "threeYr",
    label: "Help the 3-year-olds rebreed",
    what: "Extra feed or a separate group for first-calf heifers so their second calf comes on time.",
    why: "15% of sale bulls are out of 3-year-olds, and those sons sold 13% less. Winning back half of that gap.",
    pricePct: { 2029: 0.148 * 6.5, 2030: 0.148 * 6.5 },
  },
  heifers: {
    key: "heifers",
    label: "Keep replacement heifers by $W and Milk",
    what: "Keep heifers about $10 higher on $W (and higher Milk) than now.",
    why: "Each notch of a cow's $W added about 8% to her sons. Applies to sons of 2- and 3-year-olds as the new heifers come in: 24% of the sale in 2029, 39% in 2030.",
    pricePct: { 2029: ANGUS * 0.24 * 4.7, 2030: ANGUS * 0.39 * 4.7 },
  },
};

export type Market = "holds" | "cools" | "climbs";
export const MARKET_LABEL: Record<Market, string> = { holds: "Market holds", cools: "Market cools", climbs: "Market climbs" };
export const MARKET: Record<Market, Record<number, number>> = {
  holds: { 2027: 1, 2028: 1, 2029: 1, 2030: 1 },
  cools: { 2027: 1, 2028: 0.95, 2029: 0.9, 2030: 0.85 },
  climbs: { 2027: 1.05, 2028: 1.1, 2029: 1.16, 2030: 1.22 },
};

export const baseline = (y: number, m: Market) => BASE_BULLS * BASE_PRICE * MARKET[m][y];

/** Revenue with the chosen levers. `scale` stretches every effect (used for the low/high range). */
export function withChanges(y: number, m: Market, on: LeverKey[], scale = 1) {
  const pct = on.reduce((s, k) => s + (LEVERS[k].pricePct?.[y] ?? 0), 0);
  const dollars = on.reduce((s, k) => s + (LEVERS[k].dollars?.[y] ?? 0), 0);
  return (BASE_BULLS * BASE_PRICE * (1 + (scale * pct) / 100) + scale * dollars) * MARKET[m][y];
}

/** What one lever adds in a year, on its own. */
export const leverValue = (k: LeverKey, y: number, m: Market) => withChanges(y, m, [k]) - baseline(y, m);
