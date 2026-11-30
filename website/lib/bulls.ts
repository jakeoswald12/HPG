// Pure helpers shared by server and client: types, priority matching, "similar bulls", and display stats.

export type Bull = {
  id: string;
  lot: string;
  seq: string;
  name: string;
  tags: string | null;
  reg: string | null;
  breed: string | null;
  sex: string | null;
  birth: string | null;
  tattoo: string | null;
  sire: string | null;
  dam: string | null;
  mgs: string | null;
  sire_id: string | null;
  dam_id: string | null;
  page: string | null;
  desc: string | null;
  epd: Record<string, number> | null;
  pct: Record<string, number> | null;
  epd_as_of: string | null;
  perf: Partial<Record<"bw" | "ww" | "yw" | "wr" | "yr" | "sc" | "imf" | "rea" | "doc" | "udder" | "teat", number>> & { genetic?: string } | null;
  photo?: string | null;
  video?: string | null;
  tag?: "crowd" | "sleeper" | null;
};

export const TAGS = {
  crowd: { label: "Hot", hint: "One of the most-saved bulls in the sale right now. Expect plenty of bidding on him." },
  sleeper: { label: "Sleeper", hint: "His genetics rank near the top of this sale, but few buyers have looked at him yet. Worth a closer look." },
} as const;

/** The broad priorities a buyer picks from. Each maps to EPD percentile ranks (1 = best in the breed). */
export type PriorityKey = "calving" | "growth" | "maternal" | "carcass" | "docility" | "efficiency";
export const PRIORITIES: { key: PriorityKey; label: string; blurb: string; traits: string[]; words: RegExp }[] = [
  { key: "calving", label: "Calving Ease", blurb: "Live, unassisted calves — safe on heifers", traits: ["CED", "BW", "CEM"], words: /calving ease|heifer|birth|low birth|easy calving/i },
  { key: "growth", label: "Growth", blurb: "More weight at weaning and yearling", traits: ["WW", "YW", "$W"], words: /growth|perform|pounds|weaning|yearling|big|power/i },
  { key: "maternal", label: "Maternal", blurb: "Daughters you'll want to keep", traits: ["$M", "HP", "UDDR", "Teat", "Milk"], words: /maternal|udder|teat|daughter|replacement|mother|cow family|dam/i },
  { key: "carcass", label: "Carcass", blurb: "Premiums on the grid", traits: ["Marb", "RE", "CW", "$B"], words: /carcass|marbl|ribeye|grid|premium|CAB|quality grade/i },
  { key: "docility", label: "Docility", blurb: "Quiet, easy to handle and sound on his feet", traits: ["Doc", "Claw", "Angle"], words: /docil|disposition|quiet|gentle|calm|feet|foot|sound/i },
  { key: "efficiency", label: "Feed Efficiency", blurb: "More gain on less feed; cows that work on grass", traits: ["DMI", "RADG", "$EN", "MW"], words: /efficien|moderate|easy fleshing|low.input|grass|fescue/i },
];

export type Weights = Partial<Record<PriorityKey, number>>; // 0–5 importance

const traitScore = (b: Bull, t: string) => {
  const p = b.pct?.[t];
  return typeof p === "number" ? 100 - p : null; // percentile rank 1 → 99 points
};

/** 0–100 for one priority. Bulls without EPDs (SimAngus here) fall back to the catalog write-up. */
export function priorityScore(b: Bull, key: PriorityKey) {
  const def = PRIORITIES.find((p) => p.key === key)!;
  const vals = def.traits.map((t) => traitScore(b, t)).filter((v): v is number => v !== null);
  if (vals.length) return vals.reduce((a, v) => a + v, 0) / vals.length;
  return def.words.test(b.desc ?? "") ? 72 : 50;
}

export function matchScore(b: Bull, w: Weights) {
  const entries = Object.entries(w).filter(([, v]) => (v ?? 0) > 0) as [PriorityKey, number][];
  if (!entries.length) return 0;
  const total = entries.reduce((a, [, v]) => a + v, 0);
  return Math.round(entries.reduce((a, [k, v]) => a + priorityScore(b, k) * v, 0) / total);
}

/** The bull's best calls in plain words, e.g. "Top 3% Carcass Weight". */
const TRAIT_NAMES: Record<string, string> = {
  CED: "Calving Ease", BW: "Birth Weight", WW: "Weaning Weight", YW: "Yearling Weight", Milk: "Milk", HP: "Heifer Pregnancy",
  CEM: "Maternal Calving Ease", Marb: "Marbling", RE: "Ribeye", CW: "Carcass Weight", Doc: "Docility", Claw: "Claw Set", Angle: "Foot Angle",
  UDDR: "Udder", Teat: "Teat Size", "$M": "$Maternal", "$W": "$Weaned Calf", "$B": "$Beef", "$C": "$Combined", "$F": "$Feedlot", "$EN": "$Energy", DMI: "Feed Intake",
};
export function topCalls(b: Bull, n = 3) {
  if (!b.pct) return [];
  return Object.entries(b.pct)
    .filter(([k, v]) => TRAIT_NAMES[k] && typeof v === "number" && v <= 15)
    .sort((a, c) => a[1] - c[1])
    .slice(0, n)
    .map(([k, v]) => ({ trait: k, label: TRAIT_NAMES[k], pct: v }));
}

export const ageLabel = (iso: string | null) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

/** One or two numbers for cards. */
export function keyStats(b: Bull) {
  const out: { label: string; value: string }[] = [{ label: "Born", value: ageLabel(b.birth) }];
  if (b.perf?.yw) out.push({ label: "Adj. yearling wt", value: `${Math.round(b.perf.yw).toLocaleString()} lb` });
  else if (b.perf?.ww) out.push({ label: "Adj. weaning wt", value: `${Math.round(b.perf.ww).toLocaleString()} lb` });
  else if (b.epd?.CED !== undefined) out.push({ label: "CED", value: `${b.epd.CED}` });
  return out;
}

const clean = (s: string | null) => (s ?? "").replace(/^[#+*\s]+/, "").trim().toLowerCase();

/** "Customers who looked at this bull also…" — kin first, then genetic look-alikes. */
export function similarBulls(target: Bull, all: Bull[], n = 5) {
  const vec = (b: Bull) => ["CED", "BW", "WW", "YW", "Milk", "Marb", "RE", "$M", "$B", "Doc", "HP"].map((t) => b.pct?.[t]);
  const tv = vec(target);
  const dist = (b: Bull) => {
    const bv = vec(b);
    let s = 0, c = 0;
    tv.forEach((v, i) => { const w = bv[i]; if (typeof v === "number" && typeof w === "number") { s += (v - w) ** 2; c++; } });
    return c >= 5 ? Math.sqrt(s / c) : null;
  };
  const scored = all.filter((b) => b.id !== target.id).map((b) => {
    const sameSire = !!clean(b.sire) && clean(b.sire) === clean(target.sire);
    const sameDam = !!clean(b.dam) && clean(b.dam) === clean(target.dam);
    const sameMgs = !!clean(b.mgs) && clean(b.mgs) === clean(target.mgs);
    const d = dist(b);
    let score = 0; let reason = "";
    if (sameSire && sameDam) { score = 1000; reason = "Full brother"; }
    else if (sameDam) { score = 900; reason = "Maternal brother — same dam"; }
    else if (sameSire && sameMgs) { score = 800; reason = `¾ brother — same sire and grandsire`; }
    else if (sameSire) { score = 600 - (d ?? 40); reason = `Half brother — by ${titleCase(target.sire)}`; }
    else if (d !== null && d < 18) { score = 400 - d; reason = "Similar EPD profile"; }
    else if (sameMgs) { score = 300; reason = `Same maternal grandsire`; }
    else if (d !== null) { score = 200 - d; reason = "Similar EPD profile"; }
    else if (b.breed === target.breed) { score = 50; reason = `Another ${target.breed} bull`; }
    return { bull: b, score, reason };
  });
  // keep variety: at most 3 from the same sire
  const picked: typeof scored = []; const perSire: Record<string, number> = {};
  for (const s of scored.sort((a, b) => b.score - a.score)) {
    const k = clean(s.bull.sire); if ((perSire[k] ?? 0) >= 3 && s.score < 900) continue;
    perSire[k] = (perSire[k] ?? 0) + 1; picked.push(s);
    if (picked.length >= n) break;
  }
  return picked;
}

export const titleCase = (s: string | null) =>
  (s ?? "").replace(/^[#+*\s]+/, "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Sr|Ccr|Sav|Gar|Var|Tc|Tj|Lbrs|Mgr|Bubs)\b/gi, (m) => m.toUpperCase());

export const bullHref = (b: Pick<Bull, "lot">) => `/bulls/${encodeURIComponent(b.lot)}`;

/** EPD table rows in sale-book order. */
export const EPD_GROUPS: { title: string; traits: string[] }[] = [
  { title: "Production", traits: ["CED", "BW", "WW", "YW", "RADG", "DMI", "YH", "SC", "Doc", "Claw", "Angle", "PAP", "HS", "HP", "CEM", "Milk", "MW", "MH", "Teat", "UDDR"] },
  { title: "Carcass", traits: ["CW", "Marb", "RE", "Fat"] },
  { title: "$Values", traits: ["$M", "$W", "$F", "$G", "$B", "$C", "$EN"] },
];
