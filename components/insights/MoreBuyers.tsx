"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { MB } from "@/lib/insights/moreBuyersData";
import { Bullets, Columns, Figure, Fn, Section, Stat, Toggle, k$, pct, usd } from "./ui";

/* ---------------- data ---------------- */
type Yr = { y: number; bulls: number; buyers: number; ratio: number; median: number; resid: number; reg: number | null };
type Dist = { band: string; bulls: number; buyers: number; people: number; bpb: number; usd26: number; visit26: number; share: number; back: number };
type Sim = { f: number; N: number; med: number; mean: number; p25: number; p75: number; first: number; last: number; top: number };
type Tg = { band: string; n: number; states: string[]; bulls: number; avg: number };
const YEARS = MB.years as unknown as Yr[];
const DIST = MB.dist as unknown as Dist[];
const SIM = MB.sim as unknown as Sim[];
const TG = MB.targets as unknown as Tg[];
const SHARE = MB.share as unknown as { y: number; v: number[] }[];
const B = MB.base;
const P = MB.pool;
const RED = ["#5e101b", "#9b1d2e", "#c96a76", "#e3aab2", "#f3dde0"];

/** Interpolate the simulation at x% more bidders (−20% to +100%). */
function lift(x: number, k: keyof Sim): number {
  const f = 1 + x / 100;
  const s = SIM;
  if (f <= s[0].f) return s[0][k] as number;
  for (let i = 1; i < s.length; i++) {
    if (f <= s[i].f) {
      const a = s[i - 1], b = s[i];
      const t = (f - a.f) / (b.f - a.f);
      return (a[k] as number) + t * ((b[k] as number) - (a[k] as number));
    }
  }
  return s[s.length - 1][k] as number;
}
/** Upper-end estimate from the 13-sale history (log price on bulls per buyer). */
const histLift = (x: number) => (Math.exp(-MB.hist.coef * (1.83 - 1.83 / (1 + x / 100))) - 1) * 100;

const allBulls = YEARS.reduce((a, y) => a + y.bulls, 0);
const ratios = YEARS.map((y) => y.ratio);
const local = (from: number, to: number) => {
  const r = SHARE.filter((s) => s.y >= from && s.y <= to);
  return r.reduce((a, s) => a + s.v[0], 0) / r.length;
};
const within200 = DIST.slice(0, 3).reduce((a, d) => a + d.share, 0);
const y26 = YEARS[YEARS.length - 1];

export default function MoreBuyers() {
  return (
    <article className="mx-auto max-w-3xl space-y-12 px-4 pb-16 pt-5 md:pt-8">
      <header className="space-y-4">
        <Link href="/insights" className="no-print inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-stone-800"><ArrowLeft className="h-4 w-4" />All insights</Link>
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">December 2, 2026</div>
          <h1 className="mt-1 text-[34px] font-extrabold leading-[1.05] tracking-tight text-stone-900 md:text-[44px]">More Buyers, Same Bulls</h1>
          <p className="mt-2 text-lg text-stone-600">What happens to price when more people show up to bid on the same number of bulls — and how to get them there for February 27, 2027.<Fn n={1} /></p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat value="13" label="Sales studied" sub={`2014–2026, ${allBulls.toLocaleString()} bulls`} />
          <Stat value={`${Math.min(...ratios).toFixed(1)}–${Math.max(...ratios).toFixed(1)}`} label="Bulls per buyer" sub="every single year" />
          <Stat value={`${Math.round(within200 * 100)}%`} label="Bulls sold within 200 mi" sub="2022–2026" />
          <Stat value={P.target.toLocaleString()} label="Targets never reached" sub={`median ${P.targetMedMi} miles away`} tone="up" />
        </div>
      </header>

      {/* ---------- short version ---------- */}
      <Section kicker="The short version" title="Seven things to know">
        <div className="card space-y-3 border-l-4 !border-l-brand-600">
          <ol className="space-y-3 text-[16px] leading-snug text-stone-800">
            <li><b>You&apos;ve grown bulls and buyers at the same pace.</b> From {YEARS[0].bulls} bulls and {YEARS[0].buyers} buyers in 2014 to {y26.bulls} and {y26.buyers} in 2026 — about 1.8 bulls per buyer every year. That&apos;s why most of the price gain came from the cattle market, not the crowd.</li>
            <li><b>More buyers per bull does seem to lift price.</b> In the years with fewer bulls per buyer, bulls sold higher than the market explained. The evidence is thin (13 sales), but it points the same way as auction research.</li>
            <li><b>A model of your own sale says:</b> 25% more bidders on the same {B.bulls} bulls ≈ <b>+{lift(25, "med").toFixed(0)}% on the average bull, about {k$(B.gross2027 * lift(25, "mean") / 100)}</b> on a $2.0 million sale. 50% more ≈ +{lift(50, "med").toFixed(0)}%. The history hints it could be more.</li>
            <li><b>The back of the sale gains most.</b> Your last fifth of bulls sells for about {Math.round(MB.order.all[4] * 100)}% of the median. That&apos;s where buyers run out — and where new bidders lift price most (+{lift(25, "last").toFixed(0)}% at 25% more).</li>
            <li><b>Far-away buyers buy by the load.</b> Ranches 400+ miles away took {DIST[4].bpb.toFixed(1)} bulls per visit and paid more per bull ({usd(DIST[4].usd26)} vs {usd(DIST[0].usd26)} for neighbors). They&apos;re rare, and they come back less often.</li>
            <li><b>Your target list is a different crowd.</b> The {P.target.toLocaleString()} targets mostly bought high-dollar bulls at other Angus sales ($30,000–$41,000 a lot). They&apos;re top-end bidders, not the commercial men who buy most of your bulls.</li>
            <li><b>The cheapest new bidders are people who already know you:</b> {P.coldCustomer} past buyers who stopped coming and {P.cold} people on file who never bought. Call them first. Mail and Facebook go after the rest.</li>
          </ol>
        </div>
      </Section>

      <Squeeze />
      <Lockstep />
      <CrowdPrice />
      <BackOfSale />
      <Model />
      <WhereFrom />
      <NearFar />
      <Pool />
      <Research />
      <Paths />
      <Tools />
      <Calculator />

      <Section kicker="What to do" title="A plan for February 27">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["December: call the lapsed buyers", `Brian calls the ${P.coldCustomer} past buyers who skipped the last two sales. A personal call from the breeder beats any mailer. Ask what they need this year.`],
            ["December: mail the near targets first", "Send the save-the-date postcard to everyone within about 450 miles first. Those are the people who can drive in. Far targets get it too, pointed at DVAuction."],
            ["January: Facebook, three audiences", "Customers and past buyers (reminders), a lookalike built from your actual buyers (new commercial men within ~300 miles), and the target list (top-end bulls)."],
            ["January: get them to register early", "Push catalog requests and online favorites, then a text the week before: “Your favorites sell Saturday — lots 12, 48 and 103.” A registered bidder is worth far more than a catalog in a drawer."],
            ["Sale week: make far easy", "Group trucking to ND/SD and Missouri, a clear DVAuction how-to, and a phone line for bidding help. The far buyers who do come take five bulls."],
            ["After the sale: count it", "Track registered bidders, first-timers and where each came from. Next year we’ll know which path actually paid."],
          ].map(([h, b]) => (
            <div key={h} className="card !p-4"><div className="font-bold text-stone-900">{h}</div><p className="mt-1 text-[15px] leading-snug text-stone-600">{b}</p></div>
          ))}
        </div>
      </Section>

      <Footnotes />
    </article>
  );
}

/* ---------------- 1. juice vs squeeze ---------------- */
function Squeeze() {
  const s = MB.supply;
  const card = (title: string, sub: string, gross: number, med: number, strong = false) => (
    <div className={`rounded-2xl p-4 ${strong ? "bg-brand-700 text-white" : "bg-white text-stone-800 ring-1 ring-stone-200"}`}>
      <div className={`text-xs font-semibold uppercase tracking-wider ${strong ? "text-brand-100" : "text-stone-500"}`}>{title}</div>
      <div className={`text-xs ${strong ? "text-brand-100" : "text-stone-500"}`}>{sub}</div>
      <div className="mt-2 text-[28px] font-extrabold tabular-nums leading-none">{pct(gross)}</div>
      <div className={`text-xs ${strong ? "text-brand-100" : "text-stone-500"}`}>sale gross</div>
      <div className="mt-2 text-lg font-bold tabular-nums leading-none">{pct(med)}</div>
      <div className={`text-xs ${strong ? "text-brand-100" : "text-stone-500"}`}>price per bull</div>
    </div>
  );
  return (
    <Section kicker="More juice, same squeeze" title="Adding buyers vs. adding bulls">
      <p className="text-[16px] text-stone-700">Three ways to grow the 2027 sale by 25%, run through a model of your own sale.<Fn n={6} /></p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {card("25% more bulls", `${Math.round(B.bulls * 1.25)} bulls, same crowd`, s.more_bulls.gross, s.more_bulls.med)}
        {card("25% more bidders", `${B.bulls} bulls, bigger crowd`, s.more_buyers.gross, s.more_buyers.med, true)}
        {card("Both", "more bulls and more bidders", s.both.gross, s.both.med)}
      </div>
      <Bullets items={[
        <><b>More bulls brings in more money, but every bull sells for less</b> — and each extra bull has to be bred, raised, fed and developed first.</>,
        <><b>More bidders brings in less money, but almost all of it is profit.</b> Same bulls, same feed bill, higher price on every lot.</>,
        <><b>The best year is both, with buyers growing faster than bulls.</b> As long as bulls and buyers grow at the same rate (as they have since 2014), price per bull just follows the cattle market.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 2. lockstep ---------------- */
function Lockstep() {
  const [m, setM] = useState<"bulls" | "buyers" | "ratio">("ratio");
  const items = YEARS.map((y) => ({ label: `'${String(y.y).slice(2)}`, value: m === "ratio" ? y.ratio : y[m] }));
  return (
    <Section kicker="Thirteen sales" title="Buyers grew right along with bulls">
      <Figure title={m === "ratio" ? "Bulls sold per buyer" : m === "bulls" ? "Bulls sold" : "Buyers (took home at least one bull)"}
        actions={<Toggle value={m} onChange={setM} options={[{ key: "bulls", label: "Bulls" }, { key: "buyers", label: "Buyers" }, { key: "ratio", label: "Per buyer" }]} />}
        note="Auction lots that sold, 2014–2026. Private treaty not included.">
        <Columns items={items} fmt={(v) => (m === "ratio" ? v.toFixed(1) : String(v))} hi={items.length - 1} height={160} />
      </Figure>
      <Bullets items={[
        <>Bulls nearly doubled ({YEARS[0].bulls} → {y26.bulls}). Buyers nearly doubled too ({YEARS[0].buyers} → {y26.buyers}). The two lines move almost perfectly together.<Fn n={2} /></>,
        <>So the crowd has never really been &ldquo;bigger&rdquo; relative to the offering. Each year, about 1.8 bulls for every man who bought.</>,
        <><b>{y26.reg} bidder numbers were handed out in 2026; {y26.buyers} people bought.</b> About {(y26.reg ?? 0) - y26.buyers} registered bidders went home empty — they&apos;re the underbidders who set the price on the bulls that sold.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 3. crowd vs price ---------------- */
function CrowdPrice() {
  const W = 320, H = 200, pad = 34;
  const xs = YEARS.map((y) => y.ratio);
  const x0 = 1.55, x1 = 2.2, y0 = -18, y1 = 16;
  const X = (v: number) => pad + ((v - x0) / (x1 - x0)) * (W - pad - 8);
  const Y = (v: number) => 8 + ((y1 - v) / (y1 - y0)) * (H - pad - 8);
  const [sel, setSel] = useState<number | null>(2);
  // fitted line from the history model (log price vs ratio)
  const mx = xs.reduce((a, b) => a + b) / xs.length;
  const fit = (r: number) => MB.hist.coef * (r - mx) * 100;
  return (
    <Section kicker="Does the crowd move price?" title="Fewer bulls per buyer, better prices">
      <p className="text-[16px] text-stone-700">Each dot is one sale. Left-to-right: bulls per buyer. Up-and-down: how much better or worse the median bull sold than the cattle market and the long-run trend would predict.<Fn n={3} /></p>
      <Figure title="Price vs. the market, by bulls per buyer" note="Tap a dot. Dashed line = the best straight-line fit.">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
          <line x1={pad} x2={W - 8} y1={Y(0)} y2={Y(0)} stroke="#d6d3d1" />
          {[-15, -10, -5, 5, 10, 15].map((v) => <text key={v} x={pad - 4} y={Y(v) + 3} fontSize="8" textAnchor="end" fill="#a8a29e">{v > 0 ? "+" : ""}{v}%</text>)}
          {[1.6, 1.8, 2.0, 2.2].map((v) => <text key={v} x={X(v)} y={H - 14} fontSize="8" textAnchor="middle" fill="#a8a29e">{v.toFixed(1)}</text>)}
          <text x={(W + pad) / 2} y={H - 2} fontSize="8.5" textAnchor="middle" fill="#78716c">bulls per buyer →</text>
          <line x1={X(1.58)} x2={X(2.17)} y1={Y(fit(1.58))} y2={Y(fit(2.17))} stroke="#9b1d2e" strokeDasharray="4 3" strokeWidth="1.5" />
          {YEARS.map((y, i) => (
            <g key={y.y} onClick={() => setSel(i)} className="cursor-pointer">
              <circle cx={X(y.ratio)} cy={Y(y.resid)} r={sel === i ? 7 : 5} fill={sel === i ? "#7c1624" : "#c96a76"} stroke="white" strokeWidth="1.5" />
              <text x={X(y.ratio) + (y.y === 2022 ? -9 : 0)} y={Y(y.resid) - (y.y === 2022 ? 0 : 8)} fontSize="7.5" textAnchor="middle" fill="#57534e">{String(y.y).slice(2)}</text>
            </g>
          ))}
        </svg>
        {sel != null && (
          <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
            <b>{YEARS[sel].y}:</b> {YEARS[sel].bulls} bulls, {YEARS[sel].buyers} buyers ({YEARS[sel].ratio.toFixed(2)} per buyer). Median bull {usd(YEARS[sel].median)} — about {pct(YEARS[sel].resid)} vs. what the market predicted.
          </div>
        )}
      </Figure>
      <Bullets items={[
        <><b>The two &ldquo;thinnest&rdquo; crowds sold softest.</b> 2016 (2.1 bulls per buyer) and 2024 (1.9) both came in about 9–15% under the market.</>,
        <>The fit says <b>each extra 0.1 bull per buyer ≈ {Math.abs(MB.hist.coef * 10).toFixed(1)}% less per bull.</b> Turned around: one-quarter more buyers on the same bulls ≈ +{histLift(25).toFixed(0)}%.</>,
        <><b>Take that with salt.</b> Thirteen sales is a small sample, the range is wide, and good bulls also draw a crowd — so cause and effect run both ways.<Fn n={4} /> We treat it as the high end, and use the model below as the planning number.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 4. back of sale ---------------- */
function BackOfSale() {
  const [w, setW] = useState<"all" | "recent">("all");
  const f = MB.order[w];
  return (
    <Section kicker="Inside one sale day" title="Prices fade as buyers fill up">
      <Figure title="Price by fifth of the sale order (100% = that year's median bull)"
        actions={<Toggle value={w} onChange={setW} options={[{ key: "all", label: "2014–26" }, { key: "recent", label: "2022–26" }]} />}
        note="Part of the fade is by design — the best bulls sell first. The rest is buyers who already have what they came for.">
        <Columns items={f.map((v, i) => ({ label: ["First ⅕", "2nd", "3rd", "4th", "Last ⅕"][i], value: v * 100 }))} fmt={(v) => `${Math.round(v)}%`} height={160} hi={4} />
      </Figure>
      <Bullets items={[
        <>Auction researchers call this the <b>declining price pattern</b>: sell similar items one after another and later ones tend to go cheaper, in wine, art, flowers, fish and cattle alike.<Fn n={7} /></>,
        <>Every man who fills his trailer early is one less bidder for the back half. Your last fifth averages <b>{Math.round(f[4] * 100)}% of the median</b>.</>,
        <><b>That&apos;s where more bidders pay off most.</b> The front of the sale already has competition. The back is short on it.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 5. model ---------------- */
function Model() {
  const [x, setX] = useState(25);
  const med = B.median * (1 + lift(x, "med") / 100);
  const p25 = 8500 * (1 + lift(x, "p25") / 100), p75 = 14000 * (1 + lift(x, "p75") / 100);
  const bidders = Math.round(B.reg * (1 + x / 100));
  const gross = B.gross2027 * lift(x, "mean") / 100;
  const rows: [string, number][] = [["Front ⅕ of the sale", lift(x, "first")], ["Middle bulls (median)", lift(x, "med")], ["Back ⅕ of the sale", lift(x, "last")], ["Cheapest quarter", lift(x, "p25")], ["Top quarter", lift(x, "p75")]];
  const max = Math.max(...rows.map((r) => Math.abs(r[1])), 1);
  return (
    <Section kicker="The model" title="What more bidders would do in 2027">
      <p className="text-[16px] text-stone-700">We rebuilt your sale on the computer: {B.bulls} bulls selling in order, each going to the highest bidder who still wants one, at the second-highest bid. It was tuned until it sold like the real 2026 sale. Then we added bidders and re-ran it thousands of times.<Fn n={5} /></p>
      <Figure title="Slide to add bidders (same 170 bulls)" note={`Baseline: ${B.reg} registered bidders, like 2026. New bidders are assumed to be like your current ones.`}>
        <div className="flex items-baseline justify-between text-sm"><span className="font-medium text-stone-700">More registered bidders</span><span className="text-lg font-bold tabular-nums text-stone-900">{x >= 0 ? "+" : ""}{x}% <span className="text-sm font-medium text-stone-500">({bidders} bidders)</span></span></div>
        <input type="range" className="w-full accent-[#9b1d2e]" min={-20} max={100} step={5} value={x} onChange={(e) => setX(+e.target.value)} />
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-brand-700 p-3 text-center text-white"><div className="text-[11px] font-semibold uppercase tracking-wider text-brand-100">Median bull</div><div className="text-2xl font-extrabold tabular-nums">{usd(Math.round(med / 50) * 50)}</div><div className="text-[11px] text-brand-100">{pct(lift(x, "med"), 1)}</div></div>
          <div className="rounded-2xl bg-white p-3 text-center ring-1 ring-stone-200"><div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Sale gross</div><div className="text-2xl font-extrabold tabular-nums text-stone-900">{gross >= 0 ? "+" : "−"}{k$(Math.abs(gross))}</div><div className="text-[11px] text-stone-500">on a $2.0M sale</div></div>
          <div className="rounded-2xl bg-white p-3 text-center ring-1 ring-stone-200"><div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">History says</div><div className="text-2xl font-extrabold tabular-nums text-stone-900">{pct(histLift(x))}</div><div className="text-[11px] text-stone-500">high end, shaky</div></div>
        </div>
        <div className="space-y-1.5 pt-1">
          {rows.map(([l, v]) => (
            <div key={l} className="grid grid-cols-[9.5rem_1fr] items-center gap-2 text-[13px]">
              <span className="text-stone-700">{l}</span>
              <span className="relative block h-5">
                <span className="absolute left-0 top-0.5 h-4 rounded" style={{ width: `${(Math.abs(v) / max) * 80}%`, background: v >= 0 ? "#9b1d2e" : "#ead3d6" }} />
                <span className="absolute top-0 text-[12px] font-semibold tabular-nums text-stone-800" style={{ left: `calc(${(Math.abs(v) / max) * 80}% + 4px)` }}>{pct(v, 1)}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">Middle half of bulls: <b>{usd(Math.round(p25 / 250) * 250)} – {usd(Math.round(p75 / 250) * 250)}</b> (2026: $8,500 – $14,000). The cheap end climbs faster than the top, so the price spread gets <b>{x > 0 ? "tighter" : "wider"}</b>.</div>
      </Figure>
      <Bullets items={[
        <><b>Diminishing returns.</b> The first 25% more bidders is worth about +{lift(25, "med").toFixed(0)}%. Doubling the crowd is worth about +{lift(100, "med").toFixed(0)}%, not +{(lift(25, "med") * 4).toFixed(0)}%.</>,
        <><b>The top bull barely moves.</b> A $130,000 bull happens when two serious men want the same animal. One more casual bidder doesn&apos;t change that. Two more serious ones can.</>,
        <><b>Losing bidders hurts even more than gaining them helps.</b> 20% fewer bidders ≈ {pct(lift(-20, "med"))} on the median and {pct(lift(-20, "last"))} at the back of the sale. Keeping the crowd you have comes first.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 6. where they come from ---------------- */
function WhereFrom() {
  const labels = ["Under 50 mi", "50–100", "100–200", "200–400", "400+ mi"];
  return (
    <Section kicker="Where buyers come from" title="Still a local sale, but reaching farther">
      <Figure title="Share of bulls by how far the buyer lives from Osceola" note="Years before 2022 have missing addresses for many buyers, so treat early bars as rough.">
        <div className="space-y-1">
          {SHARE.map((s) => (
            <div key={s.y} className="grid grid-cols-[2.5rem_1fr] items-center gap-2">
              <span className="text-[12px] tabular-nums text-stone-500">{s.y}</span>
              <span className="flex h-5 overflow-hidden rounded">
                {s.v.map((v, i) => <span key={i} style={{ width: `${v * 100}%`, background: RED[i] }} title={`${labels[i]}: ${Math.round(v * 100)}%`} />)}
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px] text-stone-600">
          {labels.map((l, i) => <span key={l} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: RED[i] }} />{l}</span>)}
        </div>
      </Figure>
      <Bullets items={[
        <><b>Neighbors used to buy most of the sale.</b> Buyers within 50 miles took about {Math.round(local(2014, 2018) * 100)}% of the bulls in 2014–2018 and about {Math.round(local(2022, 2026) * 100)}% in 2022–2026.</>,
        <>The growth came from the 50–200 mile ring: southern Iowa and northern Missouri. <b>{Math.round(within200 * 100)}% of bulls still sell within 200 miles</b>, right in line with what Mississippi State found for bull sales generally.<Fn n={8} /></>,
        <>Online bidders on DVAuction paid the same as people in the seats (median about 97% of the in-person price, 2021–2026). Distance doesn&apos;t cost you money once they&apos;re bidding.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 7. near vs far ---------------- */
function NearFar() {
  const [m, setM] = useState<"usd26" | "bpb" | "visit26" | "back">("visit26");
  const lab = { usd26: "Price per bull (2026 dollars)", bpb: "Bulls per buyer per sale", visit26: "Spent per buyer per sale (2026 dollars)", back: "Bought again the next year" } as const;
  const fmt = (v: number) => (m === "bpb" ? v.toFixed(1) : m === "back" ? `${Math.round(v * 100)}%` : k$(v));
  return (
    <Section kicker="Close vs. far" title="Who spends more?">
      <Figure title={lab[m]}
        actions={<Toggle value={m} onChange={setM} options={[{ key: "visit26", label: "Per visit" }, { key: "usd26", label: "Per bull" }, { key: "bpb", label: "Bulls" }, { key: "back", label: "Return" }]} />}
        note={`2022–2026 sales. Buyers grouped by home address. The 400+ group is only ${DIST[4].people} ranches, mostly in the Dakotas.`}>
        <Columns items={DIST.map((d) => ({ label: d.band.replace(" mi", ""), value: d[m], sub: `${d.people} ranches` }))} fmt={fmt} height={160} hi={4} />
      </Figure>
      <Bullets items={[
        <><b>Neighbors are steady, small buyers.</b> Under 50 miles: {DIST[0].bpb.toFixed(1)} bulls a visit at about {usd(DIST[0].usd26)} each, and the most loyal ({Math.round(DIST[0].back * 100)}% back the next year).</>,
        <><b>The 50–100 mile ring pays best per bull</b> ({usd(DIST[1].usd26)}). These are bigger commercial herds that chose to make the drive.</>,
        <><b>Far buyers come for loads.</b> 400+ miles: {DIST[4].bpb.toFixed(1)} bulls a visit, about {k$(DIST[4].visit26)} per sale — four times a neighbor. But only {Math.round(DIST[4].back * 100)}% came back the next year. Each one is valuable and easy to lose.</>,
        <>That&apos;s the opposite of feeder-calf auctions, where buyers hauling farther pay less because of freight.<Fn n={9} /> Bull buyers who travel are picking you on purpose.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 8. pool ---------------- */
function Pool() {
  const rows: [string, number, number, string][] = [
    ["Customers", P.customer, P.custMedMi, "Bought at one of the last two sales"],
    ["Cold customers", P.coldCustomer, P.ccMedMi, "Bought before, skipped the last two sales"],
    ["Warm prospects", P.warm, P.warmMedMi, "Came to a sale or asked for a catalog, never bought"],
    ["Cold leads", P.cold, P.coldMedMi, "On file (past check-in lists, etc.), never engaged"],
    ["Targets", P.target, P.targetMedMi, "From Angus sale reports; have never heard from HPG"],
  ];
  const max = Math.max(...rows.map((r) => r[1]));
  return (
    <Section kicker="The untapped list" title="Who's out there">
      <Figure title="Everyone in the app, by status" note="Miles = median distance from Osceola, from each person's address.">
        <div className="space-y-2">
          {rows.map(([l, n, mi, d], i) => (
            <div key={l} className="grid grid-cols-[7.5rem_1fr] items-center gap-2">
              <div><div className="text-[13px] font-semibold text-stone-800">{l}</div><div className="text-[11px] text-stone-500">{mi} mi</div></div>
              <div>
                <span className="relative block h-5"><span className="absolute left-0 top-0.5 h-4 rounded" style={{ width: `${Math.max(2, (n / max) * 82)}%`, background: RED[Math.min(i, 3)] }} /><span className="absolute top-0 text-[12px] font-semibold tabular-nums text-stone-800" style={{ left: `calc(${Math.max(2, (n / max) * 82)}% + 4px)` }}>{n.toLocaleString()}</span></span>
                <div className="text-[11px] leading-tight text-stone-500">{d}</div>
              </div>
            </div>
          ))}
        </div>
      </Figure>
      <Figure title="The target list by distance" note="Bulls bought and average price per lot come from the Angus sale reports the list was built from. Those reports list the top-selling lots, so the averages run high.">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead><tr className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500"><th className="py-1.5 pr-2">Distance</th><th className="pr-2 text-right">Targets</th><th className="pr-2 text-right">Avg $/lot</th><th>Biggest states</th></tr></thead>
            <tbody>
              {TG.map((t) => (
                <tr key={t.band} className="border-b border-stone-100">
                  <td className="py-1.5 pr-2 font-medium text-stone-800">{t.band}</td>
                  <td className="pr-2 text-right tabular-nums">{t.n.toLocaleString()}</td>
                  <td className="pr-2 text-right tabular-nums">{t.avg ? k$(t.avg) : "—"}</td>
                  <td className="text-stone-600">{t.states.slice(0, 5).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Figure>
      <Bullets items={[
        <><b>Your buyers live about an hour away. Your targets live about 9 hours away.</b> Only {TG[0].n} targets are within 250 miles (Missouri, Iowa, Illinois); another {TG[1].n.toLocaleString()} are 250–450 miles out (SD, NE, OK, KS, MN).</>,
        <><b>Targets are mostly seedstock-level buyers.</b> They show up in sale reports because they bought top lots at $30,000–$41,000 on average — about three times your median bull. Expect a few to chase your top 20 lots, not to fill out the back of the sale.</>,
        <><b>The near-in pool is people you already have.</b> {(P.cold + P.coldCustomer + P.warm).toLocaleString()} cold leads, lapsed buyers and warm prospects live a median 60–70 miles away — the same ring as your best customers.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 9. research ---------------- */
function Research() {
  const items: [string, string, number][] = [
    ["One more bidder beats a better deal", "Economists Bulow and Klemperer proved that an auction with just one extra bidder earns more than the best possible one-on-one negotiation. Competition is worth more than bargaining skill.", 10],
    ["But only serious bidders count", "In a study of Quebec hog auctions, regular new buyers raised prices; buyers who showed up only now and then did not. A looker who already has his bulls lined up adds nothing.", 11],
    ["Rivalry, a deadline and a crowd", "Auction fever research found three things push people to bid past their plan: going head-to-head with a rival, time pressure, and an audience. A full sale barn supplies all three.", 12],
    ["Reputation sells bulls", "In a BEEF survey of commercial cattlemen, 72% bought their latest bull from a breeder they'd used 3+ years. Studies of bull prices keep finding the breeder's reputation matters.", 13],
    ["Most will drive half a day", "A Progressive Cattleman poll: 21% would drive a couple of hours to a bull sale, 41% half a day, 27% a full day, 11% several days. That's roughly 150–400 miles for most buyers.", 14],
    ["Facebook is where the older men are", "Pew (2025): 71% of U.S. adults use Facebook and most use YouTube — the only two platforms with big reach past age 65. Farmer surveys have found the same for years.", 15],
  ];
  return (
    <Section kicker="What the research says" title="Six findings from auction and cattle studies">
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map(([h, b, n]) => (
          <div key={h} className="card !p-4"><div className="font-bold text-stone-900">{h}<Fn n={n} /></div><p className="mt-1 text-[15px] leading-snug text-stone-600">{b}</p></div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------- 10. paths ---------------- */
function Paths() {
  const rows: [string, string, string, string][] = [
    ["Brian's phone calls", "Lapsed buyers, warm prospects", "Time only", "Highest. A call from the breeder is hard to ignore."],
    ["Save-the-date postcard + QR", "Everyone with an address (~3,000)", "≈ $1–2 a card", "Prospect mail usually draws 2–4% responses; past customers 5–9%."],
    ["Facebook: your own list", "Customers, past buyers, catalog requests", "$300–$1,000", "Reminders, bull videos, sale-week countdown."],
    ["Facebook: lookalike", "New people who look like your actual buyers", "$500–$2,000", "Build it from buyers, weighted by what they spent. Keep it within ~300 miles."],
    ["Facebook: target list", "The 3,334 targets", "$300–$1,000", "Top-end bulls and herd-sire prospects only."],
    ["DVAuction push", "Far targets, ND/SD buyers", "Low", "Clear how-to, help line, group trucking."],
    ["Local ground game", "Sale barns, vets, co-ops, feed stores", "Low", "Posters and catalogs where commercial men already stop."],
    ["Free herd tools (below)", "Breeders who want to learn about their own cows", "Build once", "Reasons to visit the site long before sale day."],
  ];
  return (
    <Section kicker="Paths to more bidders" title="Not just the mailer">
      <p className="text-[16px] text-stone-700">The postcard is a good start. These are the other doors, roughly in order of payoff per dollar.<Fn n={16} /></p>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-stone-200">
        <table className="w-full min-w-[560px] bg-white text-left text-[13px]">
          <thead><tr className="border-b border-stone-200 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500"><th className="p-2">Path</th><th className="p-2">Who</th><th className="p-2">Cost</th><th className="p-2">Notes</th></tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r[0]} className="border-b border-stone-100 align-top">{r.map((c, i) => <td key={i} className={`p-2 ${i === 0 ? "font-semibold text-stone-900" : "text-stone-600"}`}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      <Bullets items={[
        <><b>Build the lookalike from buyers, not targets.</b> Meta finds people like whoever you give it. Feed it the target list and it finds more seedstock breeders. Feed it your {(P.customer + P.coldCustomer).toLocaleString()} past buyers and it finds commercial cowmen — the people who fill the back of the sale. Meta wants at least 100 matched people; 1,000+ works better.<Fn n={17} /></>,
        <><b>Use the same list twice.</b> Upload the target list as its own audience so the people who got a postcard also see the bulls on Facebook that week. The postcard and the ad back each other up.</>,
        <><b>Count registered bidders, not catalog requests.</b> The goal is a bidder number. Every step (postcard → catalog → favorites → reminder text) should push toward registering.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 11. tools ---------------- */
function Tools() {
  const tools: [string, string, string, string][] = [
    ["Herd Report Card", "Upload your AAA herd export. See where your cows rank in the breed on each EPD, your herd's strengths and holes, and which HPG bulls fill the holes.", "Medium", "Best fit — ends at your catalog"],
    ["Bull Value Calculator", "What a better bull is worth over his life: extra pounds per calf × calves × years × today's calf price. Shows why a $12,000 bull can beat a $7,000 one.", "Small", "Easy share on Facebook"],
    ["Bull Matcher", "Five questions (heifers or cows? sell at weaning or keep? calving season?) → a short list of 2027 bulls that fit, saved to their favorites.", "Small", "Uses the catalog you already built"],
    ["What My Buyers Pay For", "For seedstock sellers: upload sale results, get the same kind of report as our 'What Buyers Pay For' paper.", "Medium", "For the seedstock targets; builds respect in the breed"],
    ["Calving & Breeding Log", "A stripped-down version of the Breeding tab: voice-log breedings, get due dates, export for AAA.", "Larger", "Year-round reason to stay in touch"],
    ["Sale-day Lot Tracker", "Live lot-by-lot prices and a text when one of your favorites is about to sell.", "Medium", "Pulls online bidders in on sale day"],
  ];
  return (
    <Section kicker="Give something away" title="Free tools that pull people in">
      <p className="text-[16px] text-stone-700">Pieces of the app you&apos;ve already built could be turned into free tools for other Angus breeders. Each one asks for a name and email, earns trust, and points back to the catalog.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {tools.map(([h, b, effort, why], i) => (
          <div key={h} className={`card !p-4 ${i === 0 ? "ring-2 ring-brand-600" : ""}`}>
            <div className="flex items-start justify-between gap-2"><div className="font-bold text-stone-900">{h}</div><span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{effort} build</span></div>
            <p className="mt-1 text-[15px] leading-snug text-stone-600">{b}</p>
            <p className="mt-1.5 text-[13px] font-medium text-brand-700">{why}</p>
          </div>
        ))}
      </div>
      <Bullets items={[
        <><b>Start with the Herd Report Card.</b> It answers a question every breeder has (&ldquo;how good are my cows, really?&rdquo;) and the honest answer naturally ends with &ldquo;here are the bulls that would help.&rdquo;</>,
        <><b>The Bull Value Calculator is the quickest win</b> — one page, and it speaks to the commercial men who make up most of the sale.</>,
        <>Realistically, only the two small ones can be ready before February 27. The rest are for 2028.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 12. calculator ---------------- */
function Calculator() {
  const segs: { k: string; label: string; n: number; def: number; max: number; note: string }[] = [
    { k: "cc", label: "Lapsed buyers (cold customers)", n: P.coldCustomer, def: 4, max: 25, note: "called by Brian" },
    { k: "warm", label: "Warm prospects", n: P.warm, def: 8, max: 30, note: "came before, never bought" },
    { k: "cold", label: "Cold leads", n: P.cold, def: 1, max: 10, note: "on file, never engaged" },
    { k: "near", label: "Targets within 450 mi", n: TG[0].n + TG[1].n, def: 0.5, max: 4, note: "postcard + Facebook" },
    { k: "far", label: "Targets farther out", n: P.target - TG[0].n - TG[1].n, def: 0.15, max: 2, note: "mostly online bidders" },
  ];
  const [r, setR] = useState<Record<string, number>>(Object.fromEntries(segs.map((s) => [s.k, s.def])));
  const [fb, setFb] = useState(4);
  const add = useMemo(() => segs.reduce((a, s) => a + (s.n * r[s.k]) / 100, 0) + fb, [r, fb]); // eslint-disable-line react-hooks/exhaustive-deps
  const x = (add / B.reg) * 100;
  const buyers = add * (B.buyers / B.reg);
  return (
    <Section kicker="Play with it" title="Build your own 2027 crowd">
      <Figure title="Extra registered bidders, beyond the people who'd come anyway" note={<>Percent = how many in that group end up with a bidder number (in the seats or on DVAuction) who otherwise wouldn&apos;t. About {Math.round((B.buyers / B.reg) * 100)}% of registered bidders buy at least one bull, as in 2026. Defaults are cautious guesses, not measurements.<Fn n={18} /></>}>
        <div className="space-y-3">
          {segs.map((s) => (
            <label key={s.k} className="block">
              <div className="flex justify-between gap-2 text-sm"><span className="font-medium text-stone-700">{s.label} <span className="text-stone-400">· {s.n.toLocaleString()} · {s.note}</span></span><span className="shrink-0 font-semibold tabular-nums text-stone-900">{r[s.k]}% → {Math.round((s.n * r[s.k]) / 100)}</span></div>
              <input type="range" className="w-full accent-[#9b1d2e]" min={0} max={s.max} step={s.max <= 4 ? 0.05 : 0.5} value={r[s.k]} onChange={(e) => setR({ ...r, [s.k]: +e.target.value })} />
            </label>
          ))}
          <label className="block">
            <div className="flex justify-between text-sm"><span className="font-medium text-stone-700">Brand-new people from Facebook &amp; word of mouth</span><span className="font-semibold tabular-nums text-stone-900">{fb}</span></div>
            <input type="range" className="w-full accent-[#9b1d2e]" min={0} max={40} step={1} value={fb} onChange={(e) => setFb(+e.target.value)} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-2xl bg-white p-3 text-center ring-1 ring-stone-200"><div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Extra bidders</div><div className="text-2xl font-extrabold tabular-nums">+{Math.round(add)}</div><div className="text-[11px] text-stone-500">{pct(x)} vs 2026</div></div>
          <div className="rounded-2xl bg-white p-3 text-center ring-1 ring-stone-200"><div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Extra buyers</div><div className="text-2xl font-extrabold tabular-nums">+{Math.round(buyers)}</div><div className="text-[11px] text-stone-500">take home a bull</div></div>
          <div className="rounded-2xl bg-brand-700 p-3 text-center text-white"><div className="text-[11px] font-semibold uppercase tracking-wider text-brand-100">Median bull</div><div className="text-2xl font-extrabold tabular-nums">{pct(lift(x, "med"), 1)}</div><div className="text-[11px] text-brand-100">{usd(Math.round((B.median * (1 + lift(x, "med") / 100)) / 50) * 50)}</div></div>
          <div className="rounded-2xl bg-brand-700 p-3 text-center text-white"><div className="text-[11px] font-semibold uppercase tracking-wider text-brand-100">Sale gross</div><div className="text-2xl font-extrabold tabular-nums">+{k$(B.gross2027 * lift(x, "mean") / 100)}</div><div className="text-[11px] text-brand-100">history: up to +{k$(B.gross2027 * histLift(x) / 100)}</div></div>
        </div>
      </Figure>
    </Section>
  );
}

/* ---------------- footnotes ---------------- */
function Footnotes() {
  const notes = [
    <>Data: every auction lot that sold at the HPG sale, 2014–2026 ({allBulls.toLocaleString()} bulls), from the app&apos;s sale records, with each buyer&apos;s address on file. &ldquo;Buyer&rdquo; = a bidder number that took home at least one bull. Registered bidder counts are complete only for 2024–2026 (in-person bidder numbers plus online bidders who bought; online watchers who didn&apos;t buy aren&apos;t in our records). Distances are straight-line miles from Osceola (ZIP 50213) to the buyer&apos;s ZIP code center. Contact counts and statuses are from the app on Dec 2, 2026. No buyer is named in this paper.</>,
    <>Correlation between bulls sold and buyers across the 13 sales: 0.99. Bulls per buyer ranged from {Math.min(...ratios).toFixed(2)} (2015) to {Math.max(...ratios).toFixed(2)} (2016).</>,
    <>&ldquo;Vs. the market&rdquo;: residual from a regression of log(median price) on log(CME Feeder Cattle Index in February of the sale year) and a linear year trend, 2014–2026 (n = 13). Feeder index values are rounded approximate February levels from public CME/USDA charts and are meant only to remove the big market swings; small errors in them don&apos;t change the picture. The market alone explained most of the year-to-year change (elasticity ≈ 0.55).</>,
    <>Adding bulls per buyer to that regression: coefficient {MB.hist.coef.toFixed(2)} on log price per 1.0 bull per buyer (SE {MB.hist.se.toFixed(2)}, t ≈ −2.1; 95% range roughly −0.86 to −0.03). Using mean instead of median price gives −0.50. Dropping 2016 (the most influential year) leaves the point estimate at −0.42 but the uncertainty doubles. Buyer counts are not randomly assigned: a strong set of bulls draws both more buyers and higher prices, which would bias this toward a bigger effect. The &ldquo;history says&rdquo; numbers apply this coefficient to the drop in bulls per buyer from 1.83 and should be read as an upper end.</>,
    <>Simulation: {B.bulls} lots sold in order. Each lot has a quality drawn from a log-normal distribution and sold roughly best-first (with noise, as in a real lineup). Each bidder has a personal price level (log-normal), a lot-by-lot taste (log-normal) and a cap on how many bulls he&apos;ll take, drawn from the real bulls-per-buyer counts at the 2022–2026 sales. Each lot goes to the highest bidder who still wants a bull, at the second-highest bid (an English auction). Spreads (lot quality σ = 0.25, bidder level σ = 0.15, lot taste σ = 0.35, lineup noise 30%) were picked by grid search so that, with {B.reg} bidders, the sale reproduces the 2026 price-by-fifth pattern and the 2026 middle-half spread. Each scenario is 200 runs; results are % change vs. the {B.reg}-bidder baseline. Main assumption: new bidders want bulls as much as current ones do. If new bidders are lookers, the gains are smaller (note 11).</>,
    <>Same simulation. &ldquo;25% more bulls&rdquo; = {Math.round(B.bulls * 1.25)} lots with {B.reg} bidders; &ldquo;25% more bidders&rdquo; = {B.bulls} lots with {Math.round(B.reg * 1.25)} bidders. Gross change includes the extra bulls sold; it does not subtract the cost of raising them.</>,
    <>The &ldquo;declining price anomaly&rdquo;: Ashenfelter (1989) on wine; McAfee &amp; Vincent (1993), <i>J. Economic Theory</i> 60:191–212; also seen in art, condos, flowers and fish auctions. HPG fifths: median price of each fifth of the sale order ÷ that sale&apos;s median, averaged across years.</>,
    <>Mississippi State University Extension, &ldquo;Beef Cattle Seedstock Marketing&rdquo; (P2514): most buyers at the MBCIA bull sale lived within 200 miles. HPG online vs. in-person: median price ÷ year median, 165 online lots vs. 696 in-person lots, 2021–2026.</>,
    <>Kansas State University analysis of 211 video livestock auctions (Cattlemen&apos;s Day 2021): buyers with longer hauls paid less for feeder cattle. HPG near/far: 2022–2026, buyers grouped by home ZIP; &ldquo;2026 dollars&rdquo; = price ÷ that sale&apos;s median × $11,000; &ldquo;bought again&rdquo; = share of a year&apos;s buyers in that ring who bought the following year.</>,
    <>Bulow, J. &amp; Klemperer, P. (1996), &ldquo;Auctions versus Negotiations,&rdquo; <i>American Economic Review</i> 86(1):180–194.</>,
    <>Larue, B., Pouliot, S. &amp; Jeddy, M. (2016), &ldquo;On the Number and Heterogeneity of Bidders in Livestock Auctions&rdquo; (Quebec hog auction).</>,
    <>Ku, G., Malhotra, D. &amp; Murnighan, J.K. (2005), &ldquo;Towards a competitive arousal model of decision-making: a study of auction fever in live and Internet auctions,&rdquo; <i>Organizational Behavior and Human Decision Processes</i> 96(2):89–103.</>,
    <>BEEF magazine survey of commercial cow-calf producers (Seedstock 100, Jan 2020). Reputation in bull pricing: Dhuyvetter et al. (1996), <i>J. Agricultural and Resource Economics</i> 21(2):396–410, and later bull-price studies (Chvosta, Rucker &amp; Watts 2001; Boyer et al. 2019).</>,
    <>Progressive Cattleman reader poll, &ldquo;How far are you willing to travel for a bull sale?&rdquo; Mileage is our rough conversion of drive time.</>,
    <>Pew Research Center, &ldquo;Americans&apos; Social Media Use 2025&rdquo; (Nov 20, 2025; survey of 5,022 adults). Farmer surveys: Farm Futures (2016) found Facebook by far the most-used platform among U.S. farmers.</>,
    <>Costs are rough planning ranges for a campaign this size, not quotes. Direct mail response benchmarks: ANA/DMA Response Rate Report (prospect lists about 2–4.4%, house lists 5–9%).</>,
    <>Meta requires a source audience of at least 100 matched people in one country and suggests 1,000–5,000; a customer list usually matches 40–70% of rows. A &ldquo;value-based&rdquo; lookalike lets you weight each buyer by what he spent.</>,
    <>Calculator: extra bidders = Σ (group size × percent) + new people; % change = extra ÷ {B.reg}. Price and gross come from the simulation (note 5) at that % change, on a $2.0 million 2027 baseline ({B.bulls} bulls, cattle prices held at 2026 levels, as in the earlier papers). &ldquo;History&rdquo; uses note 4. Group sizes are from the app on Dec 2, 2026; targets within 450 miles are counted by state (MO, IA, IL, SD, NE, OK, KS, MN, AR, IN, WI).</>,
  ];
  return (
    <section className="space-y-2 border-t border-stone-200 pt-6">
      <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500">Notes and sources</h2>
      <ol className="space-y-2 text-[13px] leading-relaxed text-stone-500">
        {notes.map((n, i) => <li key={i} id={`fn${i + 1}`} className="scroll-mt-20"><span className="mr-1 font-semibold text-stone-700">{i + 1}.</span>{n}</li>)}
      </ol>
      <p className="pt-2 text-xs text-stone-400">Prepared Dec 2, 2026 from HPG sale records and the app&apos;s contact list, with published auction and cattle-marketing research.</p>
    </section>
  );
}
