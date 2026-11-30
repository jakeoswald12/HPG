"use client";
import { Segmented } from "@/components/DataTable";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowDown, ArrowUp, Minus } from "lucide-react";
import { PD } from "@/lib/insights/priceDriversData";
import { Bullets, Columns, Diverge, Figure, Fn, Section, Stat, Toggle, k$, pct, usd } from "./ui";
import Projection from "./Projection";

/* ---------------- data shapes ---------------- */
type Trait = { k: string; label: string; n: number; sd: number; pct: number; lo: number; hi: number; q: number; beyond: number; qb: number; years: Record<string, number> };
type Q = { usd: number; avg: number; n: number };
const TRAITS = PD.traits as unknown as Trait[];
const T = Object.fromEntries(TRAITS.map((t) => [t.k, t])) as Record<string, Trait>;
const QUART = PD.quart as unknown as Record<string, Q[]>;
const YEARS = PD.years;
const MED = PD.med2026;
const Y0 = YEARS[0], Y1 = YEARS[YEARS.length - 1], Yp = YEARS[YEARS.length - 2];

const verdict = (t: Trait) => (t.q >= 0.05 ? "noise" : Math.abs(t.pct) >= 5 ? "strong" : "weak");
const unit: Record<string, string> = { AdjWW: " lb", AdjYW: " lb", BWt: " lb", Milk: " lb", YW: " lb", WW: " lb", CW: " lb", MW: " lb", BW: " lb" };
const fmtV = (k: string, v: number) => (k.startsWith("$") ? `$${Math.round(v)}` : Math.abs(v) >= 20 ? `${Math.round(v)}${unit[k] ?? ""}` : `${v.toFixed(Math.abs(v) < 2 ? 2 : 1)}${unit[k] ?? ""}`);

const SIRE_NAMES: Record<string, string> = {
  "Deer Valley Grow": "Deer Valley Growth Fund", "Bear Mtn North S": "Bear Mtn North Star", "Baldridge SR Goa": "Baldridge SR Goalkeeper", "Connealy High Po": "Connealy High Point",
  "Diablo Deluxe 11": "Diablo Deluxe 1104", "TJ FROSTY 318E": "TJ Frosty 318E", "TJ MAIN EVENT 50": "TJ Main Event 503B", "TJ WAR PAINT 759": "TJ War Paint 759J", "Ellingson Prolif": "Ellingson Prolific",
  "S A V Quarterbac": "S A V Quarterback 7933", "Kraye Big Countr": "Kraye Big Country 0179", "TJ TEXAS TEA 524": "TJ Texas Tea 524J", "Connealy Craftsm": "Connealy Craftsman", "High Point Signa": "High Point Signal",
  "SITZ Galactic 72": "SITZ Galactic 723G", "LBRS GENESIS G69": "LBRS Genesis G69", "OF High Point St": "O/F High Point Stockman", "HOOKS EAGLE 6E": "Hooks Eagle 6E", "Myers FairNSquar": "Myers Fair-N-Square M39",
  "Koupals BB Ident": "Koupals B&B Identity", "Deer Valley Dies": "Deer Valley Diesel 7690",
};

const growth = (Y1.median / Y0.median - 1) * 100;
const jump = (Y1.median / Yp.median - 1) * 100;
const bs = (br: string, fall: number) => PD.breedSeason.find((x) => x.br === br && x.fall === fall)!.usd;
const birth = (br: string) => PD.birth.filter((x) => x.br === br);
const aJan = birth("A").find((x) => x.label === "Jan")!.usd, aMar = birth("A").find((x) => x.label === "Mar")!.usd;
const qq = (k: string) => QUART[k];

export default function PriceDrivers() {
  return (
    <article className="mx-auto max-w-3xl space-y-12 px-4 pb-16 pt-5 md:pt-8">
      <header className="space-y-4">
        <Link href="/insights" className="no-print inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-stone-800"><ArrowLeft className="h-4 w-4" />All insights</Link>
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">November 29, 2026</div>
          <h1 className="mt-1 text-[34px] font-extrabold leading-[1.05] tracking-tight text-stone-900 md:text-[44px]">What Buyers Pay For</h1>
          <p className="mt-2 text-lg text-stone-600">Every bull sold at auction from 2022 to 2026 — {PD.n.total} of them — checked against what he brought. Here is what raises the price, what lowers it, and what buyers ignore.<Fn n={1} /></p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat value={PD.n.total.toString()} label="Bulls studied" sub="5 sales, 2022–2026" />
          <Stat value={pct(growth)} label="Median price" sub={`${usd(Y0.median)} → ${usd(Y1.median)}`} tone="up" />
          <Stat value={k$(Y1.rev)} label="2026 sale gross" sub={`vs ${k$(Y0.rev)} in 2022`} tone="up" />
          <Stat value={`${Y1.buyers}`} label="Buyers in 2026" sub={`up from ${Y0.buyers} in 2022`} tone="up" />
        </div>
      </header>

      {/* ---------- bottom line ---------- */}
      <Section kicker="The short version" title="Six things to know">
        <div className="card space-y-3 border-l-4 !border-l-brand-600">
          <ol className="space-y-3 text-[16px] leading-snug text-stone-800">
            <li><b>Pounds sell bulls.</b> The heaviest quarter of bulls (actual weaning weight) brought <b>{usd(qq("AdjWW")[3].usd)}</b>; the lightest quarter brought <b>{usd(qq("AdjWW")[0].usd)}</b>. Nothing else comes close.</li>
            <li><b>Growth that keeps going.</b> Yearling weight and carcass weight EPDs are the genetic numbers buyers pay for most. $C and $B follow.</li>
            <li><b>Calving ease pays only when it comes with growth.</b> Easy-calving bulls that also grow brought {usd(PD.combo.both.usd)}. Easy-calving bulls without growth: {usd(PD.combo.ease.usd)}.</li>
            <li><b>Early calves are worth more.</b> January-born Angus bulls brought {usd(aJan)}; March-born brought {usd(aMar)} — a {usd(aJan - aMar)} gap.</li>
            <li><b>Buyers ignore most maternal and foot numbers.</b> Milk, heifer pregnancy, $M, claw, foot angle and hair shed showed no effect on price.</li>
            <li><b>Acting on this is worth about $320,000 a year</b> by 2029–2030, on the same number of bulls. The 2027 sale should gross about $2.0 million either way, because those bulls are already born.</li>
          </ol>
        </div>
        <p className="text-sm text-stone-500">All dollar figures are in 2026 money so years compare fairly: each bull&apos;s price is scaled to the 2026 sale, where the median bull brought {usd(MED)}.<Fn n={2} /></p>
      </Section>

      <Section kicker="Looking ahead" title="What the changes are worth: 2027–2030">
        <p className="text-[16px] text-stone-700">Two paths for the next four sales. <b>Gray:</b> keep doing what you&apos;re doing; your genetics keep pace with the breed and the price follows the market. <b>Red:</b> make the changes from this paper and the cow paper. Each change is priced with the numbers found further down in this paper.</p>
        <Projection levers={["sires", "earlier", "simFall", "skippers", "threeYr", "heifers"]} fn={13} market={false} />
        <Bullets items={[
          <><b>2027 should gross about $2.0 million</b> if the market holds — a bit under 2026&apos;s $2.14 million, because we don&apos;t count on another $130,000 bull.</>,
          <><b>The two biggest levers are sires and calving date.</b> Both are decided this winter and spring, at AI time.</>,
          <>Once in place, the changes are worth roughly <b>$320,000 a year</b> at today&apos;s prices, about a 16% raise on the same number of bulls. That gap keeps paying every sale after 2030.</>,
        ]} />
      </Section>

      <BigPicture />
      <Drivers />
      <Explorer />
      <Combo />
      <Hurts />
      <Neutral />
      <Lineup />
      <Trends />
      <BreedSeason />
      <Sires />
      <Buyers />
      <Calculator />

      <Section kicker="What to do" title="Where to focus the herd">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["1. Keep pushing growth", "Yearling weight, carcass weight and $C/$B. It is the most reliable money in every one of the five sales."],
            ["2. Pair calving ease with it", "Use sires that bend the curve: high CED and high YW together. That combination tops the sale."],
            ["3. Calve earlier, tighter", "Earlier AI dates and a short breeding season move calves into January and early February."],
            ["4. Grow the fall SimAngus", "Fall-born SimAngus sell close to the Angus. Spring-born SimAngus are the softest group in the sale."],
            ["5. Don't chase what buyers ignore", "Milk, $M, HP, CEM, hair shed and foot scores don't move the price. Hold them at breed average and spend selection on growth and ease."],
            ["6. Move easy-calving bulls up", "Buyers pay more for calving ease than the lot order gives it credit for. Light birth-weight bulls deserve better spots."],
          ].map(([h, b]) => (
            <div key={h} className="card !p-4"><div className="font-bold text-stone-900">{h}</div><p className="mt-1 text-[15px] leading-snug text-stone-600">{b}</p></div>
          ))}
        </div>
      </Section>

      <Footnotes />
    </article>
  );
}

/* ---------------- 1. big picture ---------------- */
function BigPicture() {
  const [m, setM] = useState<"median" | "rev" | "buyers">("median");
  const items = YEARS.map((y) => ({ label: String(y.y), value: m === "median" ? y.median : m === "rev" ? y.rev : y.buyers, sub: m === "buyers" ? `${y.buyers - y.newBuyers} repeat` : `${y.n} bulls` }));
  return (
    <Section kicker="Five sales at a glance" title="Prices climbed, and 2026 was a breakout">
      <Figure title={m === "median" ? "Median bull price" : m === "rev" ? "Total sale gross" : "Number of buyers"}
        actions={<Toggle value={m} onChange={setM} options={[{ key: "median", label: "Price" }, { key: "rev", label: "Gross" }, { key: "buyers", label: "Buyers" }]} />}
        note="Tap a column to highlight it. Auction lots only; private treaty sales not included.">
        <Columns items={items} fmt={(v) => (m === "buyers" ? String(v) : k$(v))} hi={items.length - 1} />
      </Figure>
      <Bullets items={[
        <>Median price rose from {usd(Y0.median)} (2022) to {usd(Y1.median)} (2026). Most of that came in one year: <b>{pct(jump)} from 2025 to 2026</b>.</>,
        <>2026 rode a record cattle market — the smallest U.S. cow herd since 1951 pushed feeder prices to all-time highs. Expect some of that tailwind to fade when the herd rebuilds.</>,
        <>The sale is also bigger: {Y0.n} bulls and {Y0.buyers} buyers in 2022, {Y1.n} bulls and {Y1.buyers} buyers in 2026. Gross more than doubled.</>,
        <>The top end got hotter. In 2026 the first 10 lots averaged about 3× the median bull, up from about 2× in 2022 and 2024.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 2. ranked drivers ---------------- */
function Drivers() {
  const [show, setShow] = useState<"top" | "all">("top");
  const [pick, setPick] = useState<string | null>("AdjWW");
  const rows = [...TRAITS].sort((a, b) => b.pct - a.pct);
  const list = show === "top" ? rows.filter((t) => verdict(t) === "strong") : rows;
  const p = pick ? T[pick] : null;
  return (
    <Section kicker="What raises price" title="The traits buyers pay for, ranked">
      <p className="text-[16px] text-stone-700">How much more a bull brought for each <b>notch</b> better he was on a trait. A notch is the step from an average bull to one that beats about 5 out of 6 bulls in the sale.<Fn n={3} /> Gray bars are noise — not enough evidence to say they matter.<Fn n={4} /></p>
      <Figure title="Price lift per notch (Angus bulls with EPDs)" actions={<Toggle value={show} onChange={setShow} options={[{ key: "top", label: "Strongest" }, { key: "all", label: "All 31" }]} />}
        note="Tap any bar for the plain-English read.">
        <Diverge rows={list.map((t) => ({ key: t.k, label: t.label, value: t.pct }))} fmt={(v) => pct(v)} onPick={setPick} picked={pick} gray={(k) => verdict(T[k]) === "noise"} />
        {p && (
          <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
            <b>{p.label}:</b>{" "}
            {verdict(p) === "noise"
              ? <>no reliable effect. The range we can&apos;t rule out runs from {pct(p.lo)} to {pct(p.hi)} — it could be zero.</>
              : <>one notch ({fmtV(p.k, p.sd)}) better is worth about <b>{pct(p.pct)}</b>, roughly <b>{usd(Math.round((MED * p.pct) / 10000) * 100)}</b> on a 2026 bull. Likely range {pct(p.lo)} to {pct(p.hi)}.</>}
            {QUART[p.k] && <> Top-quarter bulls brought {usd(QUART[p.k][3].usd)} vs {usd(QUART[p.k][0].usd)} for the bottom quarter.</>}
          </div>
        )}
      </Figure>
      <Bullets items={[
        <><b>Weight you can see wins.</b> Actual weaning and yearling weights beat every EPD. Buyers trust the scale and their eyes first.</>,
        <><b>Among EPDs, growth rules:</b> YW (+{T.YW.pct.toFixed(0)}%), CW (+{T.CW.pct.toFixed(0)}%), WW (+{T.WW.pct.toFixed(0)}%). The all-around indexes $C and $B carry the same signal.</>,
        <><b>Growth past weaning matters most.</b> When all traits are weighed together, YW keeps its punch and WW fades — buyers want bulls whose calves keep gaining in the feedyard.<Fn n={5} /></>,
        <><b>Docility and carcass count, a little.</b> Docility +{T.Doc.pct.toFixed(0)}%, ribeye +{T.RE.pct.toFixed(0)}%, marbling +{T.Marb.pct.toFixed(0)}% per notch. Real, but second-tier.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 3. explorer ---------------- */
const EXPLORE: [string, string][] = [["AdjWW", "Actual weaning wt"], ["AdjYW", "Actual yearling wt"], ["YW", "YW EPD"], ["CW", "CW EPD"], ["$C", "$C"], ["$B", "$B"], ["MW", "Mature size"], ["Doc", "Docility"], ["Marb", "Marbling"], ["RE", "Ribeye"], ["CED", "CED"], ["BW", "BW EPD"], ["BWt", "Actual birth wt"], ["Milk", "Milk"], ["$M", "$M"], ["HP", "HP"], ["CEM", "CEM"], ["Claw", "Claw"], ["Angle", "Foot angle"], ["HS", "Hair shed"]];
function Explorer() {
  const [k, setK] = useState("AdjWW");
  const q = QUART[k];
  const t = T[k];
  return (
    <Section kicker="Try it yourself" title="Pick a trait, see what it paid">
      <Figure title={`${t.label}: price by quarter of the sale`} note="Bulls in each sale were split into four equal groups by the trait (lowest to highest). Bar = median price in 2026 dollars. Under each bar: the group's average value.">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <Segmented label="Trait" value={k} onChange={setK} options={EXPLORE} />
        </div>
        <Columns items={q.map((x, i) => ({ label: ["Lowest ¼", "2nd ¼", "3rd ¼", "Highest ¼"][i], value: x.usd, sub: fmtV(k, x.avg) }))} fmt={(v) => usd(v)} color={verdict(t) === "noise" ? "#ead3d6" : "#9b1d2e"} height={170} />
        <div className={`rounded-xl p-3 text-sm ${verdict(t) === "noise" ? "bg-stone-50 text-stone-600" : "bg-brand-50 text-brand-800"}`}>
          {verdict(t) === "noise" ? "Bars bounce around with no clear climb: this trait doesn't drive price." : `Highest quarter vs lowest: ${q[3].usd >= q[0].usd ? "+" : "−"}${usd(Math.abs(q[3].usd - q[0].usd))} per bull.`}
        </div>
      </Figure>
    </Section>
  );
}

/* ---------------- 4. combo ---------------- */
function Combo() {
  const c = PD.combo;
  const cell = (key: keyof typeof c, title: string, strong: boolean) => (
    <div className={`rounded-2xl p-4 ${strong ? "bg-brand-700 text-white" : key === "neither" ? "bg-stone-100 text-stone-700" : "bg-white text-stone-800 ring-1 ring-stone-200"}`}>
      <div className={`text-xs font-semibold uppercase tracking-wider ${strong ? "text-brand-100" : "text-stone-500"}`}>{title}</div>
      <div className="mt-1 text-[28px] font-extrabold tabular-nums">{usd(c[key].usd)}</div>
      <div className={`text-xs ${strong ? "text-brand-100" : "text-stone-500"}`}>{c[key].n} bulls</div>
    </div>
  );
  return (
    <Section kicker="The sweet spot" title="Calving ease + growth is the money bull">
      <Figure title="Median price by calving ease (CED) and growth (YW EPD)" note="“High” = above the middle bull in that year's sale. Angus bulls with EPDs, 2026 dollars.">
        <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 text-sm">
          <div />
          <div className="text-center text-xs font-semibold uppercase text-stone-500">Low growth</div>
          <div className="text-center text-xs font-semibold uppercase text-stone-500">High growth</div>
          <div className="text-xs font-semibold uppercase text-stone-500 [writing-mode:vertical-rl] rotate-180">Easy calving</div>
          {cell("ease", "Ease only", false)}{cell("both", "Both ★", true)}
          <div className="text-xs font-semibold uppercase text-stone-500 [writing-mode:vertical-rl] rotate-180">Harder calving</div>
          {cell("neither", "Neither", false)}{cell("growth", "Growth only", false)}
        </div>
      </Figure>
      <Bullets items={[
        <>Calving ease <b>by itself</b> barely moves the price (+{T.CED.pct.toFixed(0)}% per notch, inside the noise).</>,
        <>Add growth and it becomes the best-selling package: <b>{usd(c.both.usd - c.neither.usd)} more</b> than a bull with neither, and {usd(c.both.usd - c.growth.usd)} more than growth alone.</>,
        <>Only {c.both.n} of {c.both.n + c.ease.n + c.growth.n + c.neither.n} bulls had both. There is room to breed more of them.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 5. what hurts ---------------- */
function Hurts() {
  const b = birth("A");
  return (
    <Section kicker="What lowers price" title="The things that cost you money">
      <Figure title="Spring-born bulls: price by birth month" note="Age on sale day. Jan = born in January; Mar = born in March or later. 2026 dollars.">
        <div className="grid grid-cols-2 gap-4">
          {(["A", "S"] as const).map((br) => (
            <div key={br}><div className="mb-1 text-center text-xs font-semibold uppercase text-stone-500">{br === "A" ? "Angus" : "SimAngus"}</div>
              <Columns items={[...birth(br)].reverse().map((x) => ({ label: x.label, value: x.usd }))} fmt={k$} color={br === "A" ? "#9b1d2e" : "#d9a3ab"} height={130} /></div>
          ))}
        </div>
      </Figure>
      <Bullets items={[
        <><b>Late birthdays.</b> March calves brought {usd(b[0].usd)}, January calves {usd(b[3].usd)}. Part of that is size, but even at the same weaning weight, each extra month of age added roughly 15%.<Fn n={6} /></>,
        <><b>Spring-born SimAngus.</b> The softest group in the sale at {usd(bs("S", 0))} — about {usd(bs("A", 0) - bs("S", 0))} under spring Angus. Fall-born SimAngus hold up at {usd(bs("S", 1))}.</>,
        <><b>Heavy birth weights (hidden cost).</b> On their own they look harmless. But compared with bulls in the same lineup spot, every notch heavier at birth cost about {Math.abs(T.BWt.beyond).toFixed(0)}%.<Fn n={7} /></>,
        <><b>Leaning negative, but not proven:</b> more Milk ({pct(T.Milk.pct)} per notch) and a higher foot-angle score ({pct(T.Angle.pct)}) gave slightly lower prices. Bigger mature cow size looks good on its own, but once growth is counted it leans negative too: buyers want growth without a bigger cow.<Fn n={5} /></>,
      ]} />
    </Section>
  );
}

/* ---------------- 6. neutral ---------------- */
function Neutral() {
  const ns = TRAITS.filter((t) => ["HP", "CEM", "Milk", "$M", "Claw", "Angle", "HS", "Fat"].includes(t.k)).sort((a, b) => Math.abs(a.pct) - Math.abs(b.pct));
  const other = [
    ["Online vs. in the seats", "Online buyers paid the same as buyers in the barn, every year."],
    ["Big buyers vs. one-bull buyers", "Buyers taking 5+ bulls paid the same per bull as everyone else."],
    ["2nd, 3rd, 4th bull bought", "A buyer's later picks didn't go cheaper. The volume discount isn't buying you lower bids."],
  ];
  return (
    <Section kicker="What doesn't matter" title="Numbers buyers ignore">
      <div className="flex flex-wrap gap-2">
        {ns.map((t) => <span key={t.k} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 ring-1 ring-stone-200 text-sm text-stone-700"><Minus className="h-3.5 w-3.5 text-stone-400" />{t.label}<span className="text-xs tabular-nums text-stone-400">{pct(t.pct)}</span></span>)}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {other.map(([h, b]) => <div key={h} className="rounded-2xl border border-stone-200 bg-white p-3"><div className="text-sm font-bold text-stone-900">{h}</div><div className="mt-0.5 text-sm text-stone-600">{b}</div></div>)}
      </div>
      <Bullets items={[
        <><b>The surprise: buyers don&apos;t pay for maternal traits.</b> Heifer pregnancy, calving ease maternal, milk and the $M index made no difference. These are commercial cow-calf men buying bulls to sell calves by the pound.</>,
        <><b>Feet and hair shed:</b> no effect either way. Keep them sound and average — that is all the market asks.</>,
        <>&ldquo;Doesn&apos;t raise price&rdquo; isn&apos;t &ldquo;doesn&apos;t matter.&rdquo; A bad-footed bull still hurts your name. It just means extra selection pressure here won&apos;t show up on the sale sheet.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 7. lineup ---------------- */
function Lineup() {
  const items = PD.order.map((o) => ({ label: o.dec === 1 ? "First" : o.dec === 10 ? "Last" : `${o.dec * 10 - 9}`, value: o.usd }));
  return (
    <Section kicker="Your eye vs. the market" title="Your lineup order is right — with one blind spot">
      <Figure title="Median price by place in the sale order (each bar = 10% of lots)" note="2026 dollars. Lot position as a share of the sale, so a 140-lot and a 186-lot sale compare fairly.">
        <Columns items={items} fmt={(v) => `$${Math.round(v / 1000)}k`} height={160} hi={0} />
      </Figure>
      <Bullets items={[
        <><b>Your ranking and the buyers&apos; agree closely</b> — a 0.74 to 0.85 match each year (1.0 would be perfect), and the closest yet in 2026.<Fn n={8} /></>,
        <>The first 10% of lots bring about {k$(PD.order[0].usd)}, the last 10% about {k$(PD.order[9].usd)}. Where a bull sells explains about 6 out of 10 dollars of the difference between bulls.</>,
        <><b>The blind spot: calving ease.</b> Compared with bulls in the same spot in the order, high-CED bulls brought {pct(T.CED.beyond)} more per notch and light-birth-weight bulls {pct(-T.BW.beyond)} more. Buyers value calving ease more than the lineup does.</>,
        <>Buyers also paid a bit extra beyond the order for actual weaning weight ({pct(T.AdjWW.beyond)}), $C ({pct(T.$C.beyond)}) and docility ({pct(T.Doc.beyond)}).</>,
      ]} />
    </Section>
  );
}

/* ---------------- 8. trends ---------------- */
const HEAT = ["AdjWW", "AdjYW", "YW", "CW", "$C", "$B", "RADG", "MW", "Doc", "Marb", "RE", "CED", "BW", "Milk", "$M", "HP"];
const HYRS = ["2022", "2023", "2024", "2025", "2026"];
function heat(v: number | undefined) {
  if (v == null) return "#f5f5f4";
  const a = Math.min(1, Math.abs(v) / 0.6);
  return v >= 0 ? `rgba(155,29,46,${0.08 + a * 0.85})` : `rgba(120,113,108,${0.06 + a * 0.3})`;
}
function Trends() {
  const [cell, setCell] = useState<[string, string] | null>(null);
  const v = cell ? T[cell[0]].years[cell[1]] : null;
  return (
    <Section kicker="Year by year" title="What buyers wanted each year">
      <Figure title="How tightly each trait tracked price, by sale year" note="Darker red = the trait lined up more closely with price that year. Gray = higher trait, slightly lower price. Tap a square.">
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-[3px] text-xs">
            <thead><tr><th />{HYRS.map((y) => <th key={y} className="font-semibold text-stone-500">{y}</th>)}</tr></thead>
            <tbody>
              {HEAT.map((k) => (
                <tr key={k}>
                  <td className="max-w-[7.5rem] pr-1 text-right text-[11.5px] leading-tight text-stone-700 sm:max-w-none sm:text-[12px]">{T[k].label}</td>
                  {HYRS.map((y) => {
                    const x = T[k].years[y];
                    const on = cell?.[0] === k && cell?.[1] === y;
                    return <td key={y} className="p-0"><button type="button" onClick={() => setCell([k, y])} className={`h-7 w-full rounded-md text-[11px] font-semibold tabular-nums ${on ? "ring-2 ring-stone-900" : ""} ${x != null && Math.abs(x) > 0.35 ? "text-white" : "text-stone-700"}`} style={{ background: heat(x) }}>{x == null ? "–" : x.toFixed(2)}</button></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {cell && <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700"><b>{T[cell[0]].label}, {cell[1]}:</b> {v == null ? "not enough bulls measured that year." : Math.abs(v) < 0.15 ? "no real link to price that year." : v > 0 ? `${v >= 0.4 ? "a strong" : "a moderate"} link — higher bulls brought more.` : "higher bulls brought a little less."}</div>}
      </Figure>
      <Bullets items={[
        <><b>Tastes are steady.</b> No trait flipped from wanted to unwanted. What sold in 2022 still sells in 2026.<Fn n={9} /></>,
        <><b>Actual weight got even more important</b> — its link to price climbed to its highest level in 2026.</>,
        <><b>2025 was the &ldquo;flat&rdquo; year.</b> Every genetic number mattered less, and SimAngus sold nearly even with Angus. Buyers were paying for bulls in general.</>,
        <><b>2026 rewarded the top end and carcass.</b> Ribeye mattered more than in any year we measured, and the best bulls pulled furthest ahead of the pack.</>,
      ]} />
    </Section>
  );
}

/* ---------------- 9. breed & season ---------------- */
function BreedSeason() {
  const tile = (br: "A" | "S", fall: 0 | 1) => {
    const x = PD.breedSeason.find((r) => r.br === br && r.fall === fall)!;
    const d = x.usd - MED;
    return (
      <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
        <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">{br === "A" ? "Angus" : "SimAngus"} · {fall ? "fall-born" : "spring-born"}</div>
        <div className="mt-1 text-[26px] font-extrabold tabular-nums text-stone-900">{usd(x.usd)}</div>
        <div className={`flex items-center gap-1 text-sm font-semibold ${d >= 0 ? "text-brand-700" : "text-brand-600/60"}`}>{d >= 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}{usd(Math.abs(d))} vs median · {x.n} bulls</div>
      </div>
    );
  };
  return (
    <Section kicker="Breed and season" title="Fall SimAngus close the gap">
      <div className="grid grid-cols-2 gap-2.5">{tile("A", 0)}{tile("A", 1)}{tile("S", 0)}{tile("S", 1)}</div>
      <Figure title="SimAngus price as a share of the median bull, by year">
        <Columns items={PD.breedYear.map((y) => ({ label: String(y.y), value: Math.round(y.S * 100) }))} fmt={(v) => `${v}%`} color="#9b1d2e" height={120} hi={PD.breedYear.length - 1} />
      </Figure>
      <Bullets items={[
        <>Angus outsell SimAngus by about {usd(bs("A", 0) - bs("S", 0))} among spring calves, but only about {usd(bs("A", 1) - bs("S", 1))} among fall calves.</>,
        <>For Angus, fall-born bulls bring a little more (about {usd(bs("A", 1) - bs("A", 0))}). For SimAngus, being fall-born is worth about {usd(bs("S", 1) - bs("S", 0))}.</>,
        <>SimAngus have no Angus EPDs in our records, so the trait results above are Angus-only.<Fn n={1} /></>,
      ]} />
    </Section>
  );
}

/* ---------------- 10. sires ---------------- */
function Sires() {
  const [br, setBr] = useState<"A" | "S">("A");
  const rows = PD.sires.filter((s) => s.br === br);
  const [pick, setPick] = useState<string | null>(null);
  const pk = rows.find((s) => s.name === pick);
  return (
    <Section kicker="Sire lines" title="Some sire names sell, some don't">
      <Figure title="Sons' price vs. the sale average (sires with 10+ sons sold)" actions={<Toggle value={br} onChange={setBr} options={[{ key: "A", label: "Angus" }, { key: "S", label: "SimAngus" }]} />}
        note="Colored = a clear difference, not luck. Gray = could be luck. Tap a bar to see how many sons sold.">
        <Diverge rows={rows.map((s) => ({ key: s.name, label: `${SIRE_NAMES[s.name] ?? s.name}`, value: s.pct }))} fmt={(v) => pct(v)} gray={(k) => !rows.find((s) => s.name === k)!.sig} onPick={setPick} picked={pick} />
        {pk && <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700"><b>{SIRE_NAMES[pk.name] ?? pk.name}:</b> {pk.n} sons sold ({pk.years}), {pct(pk.pct)} vs. the average bull that year{pk.sig ? "." : " — not enough sons to rule out luck."}</div>}
      </Figure>
      <Bullets items={[
        <><b>Deer Valley Growth Fund</b> is the standout: 49 sons across all five sales, averaging about 26% above the sale.</>,
        <>Bear Mtn North Star and Connealy High Point carried the 2026 sale at the top; Baldridge SR Goalkeeper did the same in 2022–23.</>,
        <>Sire matters even after the year is accounted for — it explains about a tenth of the price spread on its own.<Fn n={10} /></>,
      ]} />
    </Section>
  );
}

/* ---------------- 11. buyers ---------------- */
function Buyers() {
  const p = PD.partial;
  return (
    <Section kicker="The buyers" title="A wider, more loyal crowd">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat value={`${Y1.buyers - Y1.newBuyers}`} label="Repeat buyers, 2026" sub={`${Math.round(((Y1.buyers - Y1.newBuyers) / Y1.buyers) * 100)}% of all buyers`} />
        <Stat value={`${Y1.newBuyers}`} label="First-time buyers, 2026" />
        <Stat value={`${p.n}`} label="⅔-interest herd sires" sub={`median ${usd(p.median)}`} />
        <Stat value={`${Math.round(p.share * 100)}%`} label="of all revenue" sub="from those ⅔-interest bulls" />
      </div>
      <Bullets items={[
        <>Repeat buyers keep growing: from {Y0.buyers - Y0.newBuyers} in 2022 to {Y1.buyers - Y1.newBuyers} in 2026.</>,
        <>The sale depends less on a few big customers. The top 10 buyers paid about 47% of the gross in 2022 and about 36% in 2026.</>,
        <>Selling ⅔ interest in elite bulls (and keeping ⅓) is working: from 3 bulls a year in 2022–23 to 8 in 2025–26, at about {(p.rel).toFixed(1)}× the median bull.<Fn n={11} /></>,
      ]} />
    </Section>
  );
}

/* ---------------- 12. calculator ---------------- */
function Calculator() {
  const c = PD.calc;
  const [v, setV] = useState<Record<string, number>>({ ...c.mean });
  const [fall, setFall] = useState(false);
  const est = useMemo(() => {
    let lp = 0;
    for (const k of Object.keys(c.mean) as (keyof typeof c.mean)[]) lp += c.coef[k] * (v[k] - c.mean[k]);
    if (fall) lp += c.coef.fall;
    return c.base * Math.exp(lp);
  }, [v, fall, c]);
  const S: [keyof typeof c.mean, string, number][] = [["AdjWW", "Adjusted weaning weight (lb)", 5], ["YW", "Yearling weight EPD", 1], ["CED", "Calving ease EPD", 1], ["Marb", "Marbling EPD", 0.05], ["Doc", "Docility EPD", 1]];
  return (
    <Section kicker="Play with it" title="What would this bull bring?">
      <Figure title="Estimated February 2027 sale price for an Angus bull" note={<>A rough guide built from the five sales, assuming the 2027 market holds at 2026 levels. It explains about half the price spread, so real bids can land 25% either side.<Fn n={12} /></>}>
        <div className="rounded-2xl bg-stone-900 p-4 text-center text-white">
          <div className="text-xs font-semibold uppercase tracking-wider text-stone-400">Estimated 2027 price</div>
          <div className="text-[40px] font-extrabold tabular-nums leading-tight">{usd(Math.round(est / 250) * 250)}</div>
          <div className="text-xs text-stone-400">average bull: {usd(Math.round(c.base / 250) * 250)}</div>
        </div>
        <div className="space-y-3">
          {S.map(([k, l, step]) => (
            <label key={k} className="block">
              <div className="flex justify-between text-sm"><span className="font-medium text-stone-700">{l}</span><span className="font-semibold tabular-nums text-stone-900">{k === "Marb" ? v[k].toFixed(2) : Math.round(v[k])}</span></div>
              <input type="range" className="w-full accent-[#9b1d2e]" min={c.rng[k][0]} max={c.rng[k][1]} step={step} value={v[k]} onChange={(e) => setV({ ...v, [k]: +e.target.value })} />
            </label>
          ))}
          <div className="flex items-center justify-between">
            <Toggle value={fall ? "f" : "s"} onChange={(x) => setFall(x === "f")} options={[{ key: "s", label: "Spring-born" }, { key: "f", label: "Fall-born" }]} />
            <button type="button" className="text-sm font-medium text-stone-500 underline" onClick={() => { setV({ ...c.mean }); setFall(false); }}>Reset</button>
          </div>
        </div>
      </Figure>
    </Section>
  );
}

/* ---------------- footnotes ---------------- */
function Footnotes() {
  const notes = [
    <>Data: every auction lot in the HPG sale records for 2022–2026 ({PD.n.total} bulls: {PD.n.angus} Angus, {PD.n.sim} SimAngus). Trait results use the {PD.n.angusEpd} Angus bulls with AAA EPDs and performance data. EPDs are today&apos;s AAA values (Nov 25, 2026), not sale-day values; older bulls&apos; EPDs have since been updated with progeny data, which adds some noise. Private treaty sales are not included. SimAngus are registered with ASA and have no AAA EPDs in our records.</>,
    <>&ldquo;2026 dollars&rdquo;: price ÷ that sale&apos;s median × the 2026 median ({usd(MED)}). Group values are medians, so one $130,000 bull can&apos;t skew them. Bulls sold as ⅔ interest are left out of the quarter tables because their price is for a share.</>,
    <>A notch = one standard deviation of the trait across the bulls studied (e.g. {fmtV("AdjWW", T.AdjWW.sd)} of adjusted weaning weight, {fmtV("YW", T.YW.sd)} of YW EPD, {T.CED.sd.toFixed(1)} of CED). Lift = from a regression of log(price) on the trait standardized within each sale year, with sale-year fixed effects and heteroskedasticity-robust (HC1) standard errors. Ranges are 95% confidence intervals.</>,
    <>&ldquo;Noise&rdquo;: with 31 traits tested, some would look important by luck. We used the Benjamini–Hochberg false discovery rate and call a trait real only if q &lt; 0.05. &ldquo;Strongest&rdquo; = real and at least ±5% per notch.</>,
    <>Joint model: log(price) on year, season, ⅔-interest flag and 17 traits at once (R² = 0.67). YW +22% per notch (p &lt; 0.001), adjusted WW +16%, while WW EPD turns negative (−8%, p = 0.02) once YW is in — the signal is post-weaning growth. A gradient-boosted tree model predicted held-out years nearly as well as held-out bulls (cross-validated R² ≈ 0.48–0.50), so the patterns are stable from sale to sale.</>,
    <>Spring-born bulls grouped by age on sale day (Jan ≈ 415+ days, early Feb 400–415, late Feb 380–400, Mar &lt; 380). Holding adjusted weaning weight constant, each 30 days of age still added about 15% (OLS with year effects).</>,
    <>&ldquo;Same lineup spot&rdquo;: the trait&apos;s effect after adding each bull&apos;s position in the sale order (and the ⅔-interest flag) to the regression. Because lot order already reflects your judgment, this shows what buyers paid for that the lineup didn&apos;t already price in. Actual birth weight: {pct(T.BWt.beyond)} per notch (q &lt; 0.001); CED {pct(T.CED.beyond)} (q &lt; 0.001); BW EPD {pct(T.BW.beyond)} (q &lt; 0.001).</>,
    <>Spearman rank correlation between lot number and price within each sale: −0.74, −0.74, −0.78, −0.76, −0.85 (2022–2026). Sale year plus lot position explains 63% of the variation in log price, vs 17% for sale year alone.</>,
    <>Trait × year interaction F-tests: none of the 31 traits changed significantly across years after correcting for multiple tests. Squares show Spearman correlations between the trait and price within each year (after removing the year&apos;s average price).</>,
    <>Sire premium = average of sons&apos; log-price residual from their sale-year mean (⅔-interest bulls excluded), shown as %. &ldquo;Clear difference&rdquo; = more than 1.96 standard errors from zero. Sire F-test p &lt; 0.001; sire explains 11% of variance beyond sale year. Part of a sire&apos;s premium comes through his sons&apos; own EPDs and lot placement.</>,
    <>⅔-interest prices are for the share sold. {PD.partial.n} bulls, {k$(PD.partial.rev)} total, median {(PD.partial.rel).toFixed(1)}× that year&apos;s median bull.</>,
    <>Calculator: OLS on log(price) with sale-year effects plus adjusted WW, YW, CED, Marb, Doc and season (R² = {PD.calc.r2}), Angus bulls with EPDs, ⅔-interest bulls excluded; scaled so the model&apos;s median equals the actual 2026 Angus median, and used as the February 2027 estimate on the assumption that bull prices hold at 2026 levels (no market trend is projected; if cattle prices move, scale the estimate the same way). Sliders are limited to the range seen in the sale (2nd–98th percentile). Each lever is &ldquo;holding the others fixed,&rdquo; so the numbers are smaller than the one-at-a-time lifts above.</>,
    <>Projection: baseline = 170 bulls (the 2026 sale) × $11,870 (2026 average without the $130,000 lot), with cattle prices held at 2026 levels. Baseline assumes HPG genetics keep pace with the breed, so relative price holds. Each change adds the effect estimated in this paper or the cow paper, weighted by the share of bulls it touches (Angus 64%, spring-born 66% of the 2026 sale). Sires: sons +11.5 lb YW and +1.5 CED on 70% AI-sired calves, valued with the calculator coefficients (note 12) → +6.3% on Angus bulls. Calving: +22% per 30 days of age (spring bulls, with sale-year and breed effects; 95% range about +17% to +29%); late calves moved up to Jan 20 = +8 days on average → +5.9% on spring bulls. Effects can&apos;t start before the 2029 sale because the 2027 and 2028 bulls are already conceived. The likely range shows every effect at 60% and 140% of the estimate. Not counted: costs (semen, synchronization, heifer development), changes in sale size, another outlier bull, or buyers paying less as high-growth bulls become common.</>,
  ];
  return (
    <section className="space-y-2 border-t border-stone-200 pt-6">
      <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500">Notes on the math</h2>
      <ol className="space-y-2 text-[13px] leading-relaxed text-stone-500">
        {notes.map((n, i) => <li key={i} id={`fn${i + 1}`} className="scroll-mt-20"><span className="mr-1 font-semibold text-stone-700">{i + 1}.</span>{n}</li>)}
      </ol>
      <p className="pt-2 text-xs text-stone-400">Prepared Nov 29, 2026 from HPG sale records and AAA data. Market context: USDA cattle inventory, Jan 2026.</p>
    </section>
  );
}
