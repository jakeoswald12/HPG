import { TRAIT, TRAITS, epd, type Eval } from "@/lib/traits";

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
export const sd = (xs: number[]) => { if (xs.length < 2) return NaN; const m = mean(xs); return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); };

/** Herd vs breed for every trait: difference in breed-average units, signed so + is "better" where a direction exists. */
export function reportCard(evals: Eval[], breed: Record<string, number>) {
  return TRAITS.map((t) => {
    const vals = evals.map((e) => epd(e, t.key)).filter((v): v is number => v != null);
    const herd = mean(vals), spread = sd(vals), ref = breed[t.key];
    const diff = herd - ref;
    const scale = Number.isFinite(spread) && spread > 0 ? spread : Math.abs(ref) || 1;
    const score = t.dir === 0 ? 0 : (t.dir * diff) / scale; // in herd standard deviations
    const pctBetter = vals.length ? vals.filter((v) => (t.dir === -1 ? v < ref : v > ref)).length / vals.length : NaN;
    return { trait: t, n: vals.length, herd, ref, diff, spread, score, pctBetter };
  }).filter((r) => r.n > 0);
}

/** Least-squares fit: y = b0 + sum(bi * xi). Returns coefficients, R² and predictions. Small ridge term keeps it stable. */
export function regress(X: number[][], y: number[], ridge = 1e-6) {
  const n = X.length, p = X[0]?.length ?? 0;
  const A = X.map((r) => [1, ...r]);
  const k = p + 1;
  const XtX = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => A.reduce((s, r) => s + r[i] * r[j], 0) + (i === j && i > 0 ? ridge : 0)));
  const Xty = Array.from({ length: k }, (_, i) => A.reduce((s, r, idx) => s + r[i] * y[idx], 0));
  const beta = solve(XtX, Xty);
  const pred = A.map((r) => r.reduce((s, v, i) => s + v * beta[i], 0));
  const ym = mean(y);
  const ssTot = y.reduce((s, v) => s + (v - ym) ** 2, 0);
  const ssRes = y.reduce((s, v, i) => s + (v - pred[i]) ** 2, 0);
  return { intercept: beta[0], coef: beta.slice(1), r2: ssTot ? 1 - ssRes / ssTot : 0, pred, n };
}
function solve(M: number[][], b: number[]) {
  const n = b.length, a = M.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
    [a[c], a[piv]] = [a[piv], a[c]];
    const d = a[c][c] || 1e-12;
    for (let j = c; j <= n; j++) a[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c]; for (let j = c; j <= n; j++) a[r][j] -= f * a[c][j]; }
  }
  return a.map((r) => r[n]);
}

/** Price drivers: price relative to that year's average, explained by standardized EPDs. */
export function priceDrivers(rows: { year: number; price: number; eval: Eval | null }[], traits: string[]) {
  const usable = rows.filter((r) => r.eval && traits.every((t) => epd(r.eval, t) != null));
  if (usable.length < traits.length + 5) return null;
  const byYear = new Map<number, number[]>();
  usable.forEach((r) => byYear.set(r.year, [...(byYear.get(r.year) ?? []), r.price]));
  const yearAvg = new Map([...byYear].map(([y, ps]) => [y, mean(ps)]));
  const stats = traits.map((t) => { const v = usable.map((r) => epd(r.eval, t)!); return { m: mean(v), s: sd(v) || 1 }; });
  const X = usable.map((r) => traits.map((t, i) => (epd(r.eval, t)! - stats[i].m) / stats[i].s));
  const y = usable.map((r) => r.price / yearAvg.get(r.year)!);
  const fit = regress(X, y);
  const overallAvg = mean(usable.map((r) => r.price));
  return {
    n: usable.length, r2: fit.r2,
    effects: traits.map((t, i) => ({ trait: t, perSd: fit.coef[i] * overallAvg, perUnit: (fit.coef[i] * overallAvg) / stats[i].s, sd: stats[i].s }))
      .sort((a, b) => Math.abs(b.perSd) - Math.abs(a.perSd)),
    predict: (e: Eval, year?: number) => {
      const xs = traits.map((t, i) => ((epd(e, t) ?? stats[i].m) - stats[i].m) / stats[i].s);
      const rel = fit.intercept + xs.reduce((s, v, i) => s + v * fit.coef[i], 0);
      return rel * (year && yearAvg.has(year) ? yearAvg.get(year)! : overallAvg);
    },
  };
}

/** Wright's inbreeding coefficient of a calf from sire s and dam d, via the tabular (covariance) method on the known pedigree. */
export type Ped = Map<string, { sire: string | null; dam: string | null }>;
export function inbreeding(s: string | null, d: string | null, ped: Ped) {
  if (!s || !d) return 0;
  const memo = new Map<string, number>();
  const gen = (id: string | null, depth = 0): number => (!id || depth > 12 ? 0 : 1 + Math.max(gen(ped.get(id)?.sire ?? null, depth + 1), gen(ped.get(id)?.dam ?? null, depth + 1)));
  const rel = (a: string | null, b: string | null, depth = 0): number => {
    if (!a || !b || depth > 24) return 0;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (memo.has(key)) return memo.get(key)!;
    let v: number;
    if (a === b) {
      const p = ped.get(a);
      v = 1 + 0.5 * rel(p?.sire ?? null, p?.dam ?? null, depth + 1);
    } else {
      // recurse through the younger animal (more generations of known ancestry)
      const [young, old] = gen(a) >= gen(b) ? [a, b] : [b, a];
      const p = ped.get(young);
      v = p ? 0.5 * (rel(p.sire, old, depth + 1) + rel(p.dam, old, depth + 1)) : 0;
    }
    memo.set(key, v);
    return v;
  };
  return 0.5 * rel(s, d);
}

/** Predicted calf EPD = average of parents. */
export function calfEpds(sire: Eval | null, dam: Eval | null) {
  const out: Record<string, number> = {};
  for (const t of TRAITS) {
    const a = epd(sire, t.key), b = epd(dam, t.key);
    if (a != null && b != null) out[t.key] = (a + b) / 2;
  }
  return out;
}

/** Score a predicted calf against goals: weights per trait (+ = want more, - = want less), standardized by breed SD guesses. */
export function goalScore(calf: Record<string, number>, goals: Record<string, number>, breed: Record<string, number>) {
  let s = 0;
  for (const [k, w] of Object.entries(goals)) {
    if (!w || calf[k] == null) continue;
    const scale = Math.abs(breed[k]) || 1;
    s += w * (calf[k] - (breed[k] ?? 0)) / scale;
  }
  return s;
}

/** Buyer taste: average standardized EPD profile of what they bought; similarity of a lot to that taste (cosine). */
export function profile(evals: Eval[], traits: string[], stats: Record<string, { m: number; s: number }>) {
  return traits.map((t) => { const v = evals.map((e) => epd(e, t)).filter((x): x is number => x != null); return v.length ? (mean(v) - stats[t].m) / (stats[t].s || 1) : 0; });
}
export function cosine(a: number[], b: number[]) {
  const dot = a.reduce((s, v, i) => s + v * b[i], 0), na = Math.hypot(...a), nb = Math.hypot(...b);
  return na && nb ? dot / (na * nb) : 0;
}
export function traitStats(evals: Eval[], traits: string[]) {
  return Object.fromEntries(traits.map((t) => { const v = evals.map((e) => epd(e, t)).filter((x): x is number => x != null); return [t, { m: mean(v), s: sd(v) || 1 }]; }));
}
export const directionWord = (k: string) => (TRAIT[k]?.dir === -1 ? "lower is better" : TRAIT[k]?.dir === 1 ? "higher is better" : "depends on your program");
