"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { MC } from "@/lib/insights/moneyCowsData";
import { Bullets, Columns, Diverge, Figure, Fn, Section, Stat, Toggle, k$, pct, usd } from "./ui";
import Projection from "./Projection";

type Gen = { k: string; label: string; pct: number; q: number; sd: number };
type Cow = { tag: string; name: string; age: number; W: number; day: number; season: string; ci: number | null; sons: number; val: number; yr: number };
const GEN = MC.cowGen as unknown as Gen[];
const KEEP = MC.keep as unknown as Cow[];
const WATCH = MC.watch as unknown as Cow[];
const M = MC.M26;
const rep = MC.repeat;
const top3 = rep[2], low3 = rep[0];
const ageAdj = MC.damAgeAdj as unknown as Record<string, { pct: number; p: number }>;
const cd = MC.calvingDate;
const heiferDay = MC.dosByAge[0].day, threeDay = MC.dosByAge[1].day;
const long = MC.ci.bins[4].n, ciN = MC.ci.n;
const seasonDay = (c: Cow) => {
  // day of season → rough date label
  const start = c.season === "F" ? new Date(2026, 7, 1) : new Date(2026, 0, 1);
  const d = new Date(start.getTime() + (c.day - 1) * 86400000);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export default function MoneyCows() {
  return (
    <article className="mx-auto max-w-3xl space-y-12 px-4 pb-16 pt-5 md:pt-8">
      <header className="space-y-4">
        <Link href="/insights" className="no-print inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-stone-800"><ArrowLeft className="h-4 w-4" />All insights</Link>
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">November 29, 2026</div>
          <h1 className="mt-1 text-[34px] font-extrabold leading-[1.05] tracking-tight text-stone-900 md:text-[44px]">The Money Cows</h1>
          <p className="mt-2 text-lg text-stone-600">Which cows actually make the money, what they have in common, and which ones to build the 2027 herd around.<Fn n={1} /></p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat value={MC.dams.toLocaleString()} label="Cows studied" sub={`${MC.calves.toLocaleString()} registered calves`} />
          <Stat value={String(MC.active)} label="Cows calving now" sub="calved in 2025 or 2026" />
          <Stat value={String(MC.soldSons)} label="Sons sold" sub="with a known mother, 2022–26" />
          <Stat value={`${Math.round(MC.conc.top10 * 100)}%`} label="of son dollars" sub="came from the top 10% of cows" />
        </div>
      </header>

      <Section kicker="The short version" title="Seven things to know">
        <div className="card space-y-3 border-l-4 !border-l-brand-600">
          <ol className="space-y-3 text-[16px] leading-snug text-stone-800">
            <li><b>One great son doesn&apos;t make a great cow.</b> Cows whose first son sold in the top third ({usd(top3.first)}) had next sons that brought {usd(top3.next)} — barely above the herd. Most of a single sale price is luck.</li>
            <li><b>Her EPDs tell you more than her family name.</b> A cow&apos;s $W, Milk, YW and $C all predicted what her sons brought. Her family name (Blackbird, Erica, Blackcap…) did not.</li>
            <li><b>Early calvers are the money cows.</b> Sons born January 1–15 brought {usd(cd[0].usd)}. Sons born in the second half of February brought {usd(cd[3].usd)}.</li>
            <li><b>First-calf heifers raise the best sellers.</b> They calve earliest and carry the newest genetics. Their sons brought {usd(MC.damAge[0].usd)}, the most of any age group. The $130,000 bull was out of a first-calf heifer.</li>
            <li><b>Watch the 3-year-old slump.</b> A cow&apos;s second calf comes about {Math.round(threeDay - heiferDay)} days later in the season, and those sons sell about {Math.abs(ageAdj["3"].pct).toFixed(0)}% less, even after counting genetics and calving date.</li>
            <li><b>More bulls than heifers is luck.</b> No cow threw more bull calves than a coin flip would predict. Don&apos;t select for it.</li>
            <li><b>The cow-herd changes are worth about $190,000 a year</b> starting with the 2029 sale. The 2027 and 2028 bulls are already on the ground.</li>
          </ol>
        </div>
        <p className="text-sm text-stone-500">Dollar figures are in 2026 money: each son&apos;s price is scaled to the 2026 sale, where the median bull brought {usd(M)}.<Fn n={2} /></p>
      </Section>

      <Section kicker="Looking ahead" title="What the cow-herd changes are worth: 2027–2030">
        <p className="text-[16px] text-stone-700">Two paths for the next four sales. <b>Gray:</b> keep running the cows the way you do now. <b>Red:</b> make the cow-herd changes from this paper. Sire and SimAngus changes are in the &ldquo;What Buyers Pay For&rdquo; paper.</p>
        <Projection levers={["earlier", "skippers", "threeYr", "heifers"]} fn={11} />
        <Bullets items={[
          <><b>Calving date is the cow herd&apos;s biggest lever</b>, about $80,000 a year on its own.</>,
          <><b>Culling skippers pays in bull count, not price:</b> about 8 more bulls a sale from the same cows&apos; grass.</>,
          <>The cow changes alone are worth roughly <b>$190,000 a year</b> once they&apos;re in place. Add better sires and fall SimAngus from the other paper and it&apos;s about $320,000.</>,
        ]} />
      </Section>

      <TopCows />
      <Repeat />
      <Genetics />
      <Families />
      <Timing />
      <Fertility />
      <Lists />

      <Section kicker="What to do" title="How to run the cow herd for money">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["1. Pick cows on their numbers", "Rank by $W, YW, Milk and $C, not by one hot son or a family name. Those numbers predicted son price; the rest didn't."],
            ["2. Reward early calving", "Every calf born in the first 15 days is worth thousands more. Keep the cows that calve early every year and AI them first."],
            ["3. Help the 3-year-olds rebreed", "Second-calvers slip about two weeks. Extra feed after first calving, or a separate group, can win that back."],
            ["4. Cull the skippers", `About ${Math.round((long / ciN) * 100)}% of cows had a calving interval over 450 days — they missed a year. A missed year costs you a whole bull calf.`],
            ["5. Lean on young genetics", "Heifers by the newest sires raise the top sellers. Keep a strong replacement program instead of carrying old cows for their pedigree."],
            ["6. Prove a cow with three sons, not one", "Wait for two or three sons before calling a cow a money cow or flushing her. One big sale is mostly luck."],
          ].map(([h, b]) => <div key={h} className="card !p-4"><div className="font-bold text-stone-900">{h}</div><p className="mt-1 text-[15px] leading-snug text-stone-600">{b}</p></div>)}
        </div>
      </Section>

      <Footnotes />
    </article>
  );
}

/* ---------- top cows ---------- */
function TopCows() {
  return (
    <Section kicker="Where the money came from" title="The cows behind the biggest checks">
      <Figure title="Top 12 cows by total son sales, 2022–2026" note={<>Totals in 2026 dollars. ⅔-interest sales count at the price paid for the share. &ldquo;Calves&rdquo; = calves on her AAA record.<Fn n={3} /></>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-stone-500"><th className="py-1.5 pr-2">Cow</th><th className="px-2 text-right">Sons</th><th className="px-2 text-right">Total</th><th className="px-2 text-right">Best son</th><th className="pl-2 text-right">Calves</th></tr></thead>
            <tbody>
              {MC.topCows.map((c) => (
                <tr key={c.tag + c.name} className="border-t border-stone-100">
                  <td className="py-2 pr-2"><div className="font-semibold text-stone-900">{c.tag}</div><div className="text-xs text-stone-500">{c.name.replace(/^High ?Point /i, "")} · b. {c.born}{c.active ? "" : " · not calving now"}</div></td>
                  <td className="px-2 text-right tabular-nums">{c.sons}</td>
                  <td className="px-2 text-right font-semibold tabular-nums">{k$(c.rev)}</td>
                  <td className="px-2 text-right tabular-nums">{k$(c.best)}</td>
                  <td className="pl-2 text-right tabular-nums">{c.calves ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Figure>
      <Bullets items={[
        <>The top 10% of cows produced {Math.round(MC.conc.top10 * 100)}% of all son dollars; the top 20% produced {Math.round(MC.conc.top20 * 100)}%. A few cows carry a lot of the sale.</>,
        <>But look closely: the biggest totals come from <b>one or two huge sons</b>, not a steady string of good ones. Blackbird 3181 is on top with a single $130,000 bull.</>,
        <>Only {MC.repeatN} cows have had two or more sons through the sale ring since 2022, so no cow has a long track record yet.</>,
      ]} />
    </Section>
  );
}

/* ---------- repeatability ---------- */
function Repeat() {
  return (
    <Section kicker="Can you call it early?" title="A big first son doesn't mean the next one will be">
      <Figure title="Cows grouped by their first son's price: first son vs. later sons" note={<>Cows with 2+ sons sold ({MC.repeatN} cows). Dark bar = first son; light bar = average of the sons that came after.<Fn n={4} /></>}>
        <div className="grid grid-cols-3 gap-3">
          {rep.map((r) => (
            <div key={r.label}>
              <Columns items={[{ label: "1st son", value: r.first }, { label: "Later", value: r.next }]} fmt={k$} height={140} color={r.label === "Top" ? "#9b1d2e" : "#d9a3ab"} />
              <div className="mt-1 text-center text-xs font-semibold text-stone-600">{r.label} third</div>
            </div>
          ))}
        </div>
      </Figure>
      <Bullets items={[
        <>Cows with a top-third first son: {usd(top3.first)} → {usd(top3.next)} next time. Cows with a bottom-third first son: {usd(low3.first)} → {usd(low3.next)}. <b>Both groups drift back toward the middle.</b></>,
        <>The match between a cow&apos;s first son and her later sons is weak ({MC.repeatR} on a 0-to-1 scale) and could be chance.</>,
        <>That&apos;s because each son also depends on his sire, his birth date, his weight that year and the crowd that day. The cow is only one piece.</>,
      ]} />
    </Section>
  );
}

/* ---------- cow genetics ---------- */
function Genetics() {
  const [pick, setPick] = useState<string | null>("d_W");
  const p = GEN.find((g) => g.k === pick);
  return (
    <Section kicker="What makes a money cow" title="Her numbers predict her sons' price">
      <Figure title="Son price lift per notch of the cow's own EPD" note="Tap a bar. Gray = no reliable effect. A notch is the step from an average cow to one better than about 5 of 6.">
        <Diverge rows={[...GEN].sort((a, b) => b.pct - a.pct).map((g) => ({ key: g.k, label: g.label, value: g.pct }))} fmt={(v) => pct(v)} onPick={setPick} picked={pick} gray={(k) => GEN.find((g) => g.k === k)!.q >= 0.05} />
        {p && <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700"><b>{p.label}:</b> {p.q >= 0.05 ? "no reliable link to what her sons brought." : <>each notch ({p.k === "d_W" || p.k === "d_C" || p.k === "d_B" || p.k === "d_M" ? "$" : ""}{p.sd.toFixed(p.sd < 10 ? 1 : 0)}) higher on the cow is worth about <b>{pct(p.pct)}</b> per son, or about {usd(Math.round((M * p.pct) / 10000) * 100)} on a 2026 bull.</>}</div>}
      </Figure>
      <Bullets items={[
        <><b>$W is the best single number for picking cows.</b> It measures pounds of weaned calf, which is exactly what bull buyers pay for.</>,
        <><b>The surprise: Milk.</b> Buyers don&apos;t pay for Milk in a bull, but a heavier-milking cow weans a heavier son, and heavier sons sell for more.<Fn n={5} /></>,
        <><b>$M, heifer pregnancy and docility on the cow didn&apos;t show up</b> in her sons&apos; price. Keep them sound, but they won&apos;t move the sale.</>,
        <>A cow&apos;s own weaning ratio as a calf didn&apos;t predict much either. Her EPDs, which include her relatives and her calves, are the better guide.</>,
      ]} />
    </Section>
  );
}

/* ---------- families ---------- */
function Families() {
  const fams = MC.families;
  return (
    <Section kicker="Cow families" title="Family names don't predict price">
      <Figure title="Sons' price vs. the sale average, by cow family (families with 20+ cows)" note={<>Number in parentheses = sons sold. Families traced through the maternal line. Colored = clearly different from average; gray = could be luck.<Fn n={6} /></>}>
        <Diverge rows={fams.map((f) => ({ key: f.name, label: `${f.name} (${f.sons})`, value: f.prem }))} fmt={(v) => pct(v)} gray={(k) => !fams.find((f) => f.name === k)!.sig} />
      </Figure>
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full text-[13px] sm:text-sm">
          <thead><tr className="text-left text-[10px] uppercase tracking-wider text-stone-500 sm:text-[11px]"><th className="px-2 py-2">Family</th><th className="px-2 text-right">Cows</th><th className="px-1.5 text-right">Calving now</th><th className="px-1.5 text-right">Calves/ cow</th><th className="px-1.5 text-right">Interval</th><th className="px-2 text-right">$W</th></tr></thead>
          <tbody>{[...fams].sort((a, b) => b.cows - a.cows).map((f) => (
            <tr key={f.name} className="border-t border-stone-100"><td className="px-2 py-1.5 font-medium">{f.name}</td><td className="px-1.5 text-right tabular-nums">{f.cows}</td><td className="px-1.5 text-right tabular-nums">{f.active}</td><td className="px-1.5 text-right tabular-nums">{f.calves}</td><td className="px-1.5 text-right tabular-nums">{f.ci}</td><td className="px-2 text-right tabular-nums">${f.W}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <Bullets items={[
        <><b>Family explains almost none of the difference in son price</b> (about 1%). The individual cow and her mating matter far more.</>,
        <>The families also look alike on fertility: calving intervals and calves per cow don&apos;t differ by more than chance.</>,
        <><b>Worth a look:</b> Katinka, Barbara and Queen sons sold 10–17% under average. With this many families compared, that could still be luck, but it&apos;s the place to start if you&apos;re trimming.</>,
        <>Forever Lady and Pride lean high, but not by enough to prove it.</>,
      ]} />
    </Section>
  );
}

/* ---------- calving date and cow age ---------- */
function Timing() {
  const [v, setV] = useState<"date" | "age">("date");
  return (
    <Section kicker="Timing" title="Early calves and young cows sell best">
      <Figure title={v === "date" ? "Son price by birth date (spring calves)" : "Son price by the cow's age when he was born"}
        actions={<Toggle value={v} onChange={setV} options={[{ key: "date", label: "Birth date" }, { key: "age", label: "Cow age" }]} />}
        note="Median son price in 2026 dollars.">
        {v === "date"
          ? <Columns items={cd.map((x) => ({ label: x.label, value: x.usd, sub: `${x.n} sons` }))} fmt={k$} height={160} hi={0} />
          : <Columns items={MC.damAge.map((x) => ({ label: x.label.replace(" (first calf)", ""), value: x.usd, sub: `${x.n}` }))} fmt={k$} height={160} hi={0} />}
      </Figure>
      <Bullets items={[
        <><b>Calving date:</b> sons born in the first half of January brought {usd(cd[0].usd)}; late-February sons {usd(cd[3].usd)}. Even with genetics counted, each month later costs about {Math.abs(MC.dosPer30).toFixed(0)}%.<Fn n={7} /></>,
        <><b>First-calf heifers</b> calved around day {heiferDay} of the season (mid-January) — two weeks ahead of everyone else — and their sons topped the sale.</>,
        <><b>Second calves</b> came around day {threeDay}. Those sons sold {Math.abs(ageAdj["3"].pct).toFixed(0)}% under heifer sons, after counting genetics and birth date. That&apos;s the classic rebreeding slump.</>,
        <><b>Old cows&apos; sons sell for less</b> (9+ year olds), but mostly because old cows carry older, weaker genetics. Age by itself wasn&apos;t a proven cost once EPDs were counted.</>,
      ]} />
    </Section>
  );
}

/* ---------- fertility and longevity ---------- */
function Fertility() {
  const s = MC.survival;
  return (
    <Section kicker="Fertility and staying power" title="Calving every year is where most cows fall short">
      <div className="grid gap-4 md:grid-cols-2">
        <Figure title="Calving interval (days between calves)" note={`Median ${MC.ci.median} days. ${ciN} cows with 2+ calves; flush donors left out.`}>
          <Columns items={MC.ci.bins.map((b) => ({ label: b.label, value: b.n }))} fmt={(x) => String(x)} height={130} color="#d9a3ab" hi={4} />
        </Figure>
        <Figure title="Calves on each cow's AAA record" note="Lifetime calves, all cows that have calved.">
          <Columns items={MC.calvesPerCow.map((b) => ({ label: b.label, value: b.n }))} fmt={(x) => String(x)} height={130} color="#d9a3ab" hi={4} />
        </Figure>
      </div>
      <Figure title="How long cows last (cows born 2010–2016)" note={<>Share of cows that were still calving at each age.<Fn n={8} /></>}>
        <div className="grid grid-cols-4 gap-2 text-center">
          {[["6", s.a6], ["8", s.a8], ["10", s.a10], ["12", s.a12]].map(([a, v]) => (
            <div key={a as string}>
              <div className="relative mx-auto h-20 w-20">
                <svg viewBox="0 0 36 36" className="h-20 w-20 -rotate-90"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#f5dfe2" strokeWidth="3.5" /><circle cx="18" cy="18" r="15.9" fill="none" stroke="#9b1d2e" strokeWidth="3.5" strokeDasharray={`${(v as number) * 100} 100`} strokeLinecap="round" /></svg>
                <span className="absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums">{Math.round((v as number) * 100)}%</span>
              </div>
              <div className="mt-1 text-xs text-stone-600">age {a}+</div>
            </div>
          ))}
        </div>
      </Figure>
      <Bullets items={[
        <><b>Half the herd is on a tight 12-month schedule</b> ({MC.ci.bins[0].n + MC.ci.bins[1].n} cows at 380 days or less). But <b>{long} cows ({Math.round((long / ciN) * 100)}%) averaged over 450 days</b>, which means they skipped a year somewhere.</>,
        <>Heifers calve at about 2 years old ({MC.afc.toFixed(1)} median). That&apos;s right on target.</>,
        <>Only about a third of cows are still calving at 8, and 1 in 6 at 10. {MC.calvesPerCow[4].n} cows have 10 or more calves on record — those are the true long-haul cows.</>,
        <><b>Bulls vs. heifers:</b> across {MC.sex.cows} cows with 5+ calves, {Math.round(MC.sex.pBull * 100)}% were bulls. {MC.sex.skewed} cows threw 75%+ bulls, about what a coin flip predicts ({MC.sex.expected}). It&apos;s luck.<Fn n={9} /></>,
      ]} />
    </Section>
  );
}

/* ---------- 2027 lists ---------- */
function Lists() {
  const [l, setL] = useState<"keep" | "watch">("keep");
  const rows = l === "keep" ? KEEP : WATCH;
  return (
    <Section kicker="For the 2027 calf crop" title="Cows to build around, and cows to watch">
      <Figure title={l === "keep" ? "Highest expected bull-calf value per year" : "Lowest expected bull-calf value per year"}
        actions={<Toggle value={l} onChange={setL} options={[{ key: "keep", label: "Build around" }, { key: "watch", label: "Watch" }]} />}
        note={<>What her next son should bring (from her $W, usual calving date, age at next calving and her sons so far), scaled down if she doesn&apos;t calve every 12 months. {MC.activeRanked} cows ranked. Middle cow ≈ {usd(MC.valSpread[1])}; top 10% ≈ {usd(MC.valSpread[2])}+; bottom 10% ≈ {usd(MC.valSpread[0])} or less.<Fn n={10} /></>}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] sm:text-sm">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-stone-500 sm:text-[11px]"><th className="py-1.5 pr-1">Cow</th><th className="px-1 text-right">Age*</th><th className="px-1 text-right">$W</th><th className="px-1 text-right">Calves</th><th className="px-1 text-right">Interval</th><th className="pl-1 text-right">Per yr</th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.tag + c.name} className="border-t border-stone-100">
                <td className="py-2 pr-1"><div className="font-semibold text-stone-900">{c.tag}</div><div className="text-[11px] leading-tight text-stone-500">{c.name.replace(/^High ?Point /i, "").replace(/\s*\S*\d\S*$/, "")}</div></td>
                <td className="px-1 text-right tabular-nums">{c.age.toFixed(0)}</td>
                <td className="px-1 text-right tabular-nums">${c.W}</td>
                <td className="px-1 text-right tabular-nums">{seasonDay(c)}</td>
                <td className="px-1 text-right tabular-nums">{c.ci ?? "—"}</td>
                <td className={`pl-1 text-right font-semibold tabular-nums ${l === "keep" ? "text-brand-700" : "text-brand-600/60"}`}>{k$(c.yr)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Figure>
      <Bullets items={[
        <>The &ldquo;build around&rdquo; cows combine high $W, early calving and a calf every 12 months. Most are fall calvers in their prime. These are the first cows to AI to your best sires, and the best candidates if you flush.</>,
        <>Most &ldquo;watch&rdquo; cows made the list because they skip years (intervals of 500–900 days), not because of poor genetics. A cow that misses a year gives up a whole calf.</>,
        <>*Age = how old she&apos;ll be at her next calving. Calves = her usual calving date. Interval = average days between her calves.</>,
        <>This ranking is a starting point for your eye, not a replacement for it. Udders, feet and disposition aren&apos;t in it.</>,
      ]} />
    </Section>
  );
}

/* ---------- footnotes ---------- */
function Footnotes() {
  const notes = [
    <>Data: {MC.dams.toLocaleString()} registered Angus cows that have at least one registered calf in HPG&apos;s AAA records ({MC.calves.toLocaleString()} calves), plus every 2022–2026 auction bull linked to his dam (465 sons; 445 sold outright, 20 as ⅔ interest). <b>Gaps:</b> sales from 2014–2021 (668 bulls) aren&apos;t linked to individual animals yet; the 237 SimAngus sold 2022–26 have no dam on record (they&apos;re registered with ASA, not AAA); 54 Angus sold 2022–26 aren&apos;t in the AAA herd export; and calves that were never registered (steers, cull bulls, open heifers) aren&apos;t counted. Cull and death dates aren&apos;t recorded, so &ldquo;still calving&rdquo; means a calf was registered in 2025 or 2026.</>,
    <>&ldquo;2026 dollars&rdquo;: son&apos;s price ÷ that sale&apos;s median × the 2026 median ({usd(M)}). Sons sold as ⅔ interest are left out of per-son comparisons (their price is for a share) but included in the cow totals in the top-12 table.</>,
    <>Totals cover 2022–2026 sales only, so a cow born before about 2015 had sons sold before our linked records begin. &ldquo;Calves&rdquo; is the AAA count of calves reported for her (it includes unregistered calves weighed through AAA performance programs).</>,
    <>Repeatability: each son&apos;s log price minus his sale-year average. Correlation between a cow&apos;s first son and the average of her later sons: r = {MC.repeatR} (p = {MC.repeatP}, {MC.repeatN} cows). A mixed model puts the share of son-price variation explained by the dam at about 8% (about 10% after accounting for the son&apos;s sire). The &ldquo;per year&rdquo; estimate shrinks each cow&apos;s own record toward average by that amount.</>,
    <>Cow EPDs vs. son price: log son price on the cow&apos;s EPD (standardized), with sale-year effects and robust standard errors; Benjamini–Hochberg false discovery rate across the 13 measures, real if q &lt; 0.05. Cow EPDs are current AAA values.</>,
    <>Families: each cow is assigned the name of the oldest named female in her maternal line in our records (89% of daughters already carry their dam&apos;s family name). Family share of son-price variation ≈ 1% (mixed model); Kruskal–Wallis test across families p = 0.09. Family flags = more than 1.96 standard errors from zero, not corrected for testing 14 families.</>,
    <>Calving-date effect: day of the calving season (Jan 1 for spring, Aug 1 for fall) in a regression of log son price on sale year, season, cow age group and the cow&apos;s $W: {MC.dosPer30}% per 30 days (p = {MC.dosP.toFixed(3)}). Cow age effects from the same model, relative to first-calf heifers: 3-year-olds {ageAdj["3"].pct}% (p = {ageAdj["3"].p}); 4–5 {ageAdj["4-5"].pct}% (p = {ageAdj["4-5"].p}); 9–11 {ageAdj["9-11"].pct}% (p = {ageAdj["9-11"].p}); 12+ {ageAdj["12+"].pct}% (p = {ageAdj["12+"].p}).</>,
    <>Longevity: cows born 2010–2016 ({MC.survival.n} cows) by age at their last registered calf. Cows that left the herd early and had no registered calves don&apos;t appear, so true early losses are higher.</>,
    <>Sex ratio: chi-square test for extra variation in bull-calf share across {MC.sex.cows} cows with 5+ calves on the AAA record: p = {MC.sex.p}, i.e. no sign that any cow leans toward bulls.</>,
    <>Per-year estimate: regression of log son price on sale year, the cow&apos;s $W, her calving day, season and age group (R² = 0.15), predicted for each cow that calved in 2025–26 at her age in February 2027, plus her own son record shrunk toward average (see note 4), scaled to the 2026 median, then multiplied by 365 ÷ her calving interval (capped at 1). Expect real prices to vary widely around it. Flush donors (45 cows) are included; ET calves are counted as hers.</>,
    <>Projection: same model as the &ldquo;What Buyers Pay For&rdquo; paper (its note 13). Baseline = 170 bulls × $11,870 times a market factor. Cow-herd changes: calving earlier (+22% per 30 days of age, spring bulls; +5.9% on the 66% of bulls born in spring); culling skippers (about 5% more calves, so 8 more bulls at the bottom-quarter price of $8,500); helping 3-year-olds rebreed (half of the 13% gap on the 15% of bulls out of 3-year-olds); and heifers kept $10 higher on $W (about +4.7% on their sons, which are 24% of the sale in 2029 and 39% in 2030, Angus only). Nothing changes before 2029 because the 2027 and 2028 bulls are already conceived. Likely range = every effect at 60–140% of the estimate. Costs aren&apos;t counted.</>,
  ];
  return (
    <section className="space-y-2 border-t border-stone-200 pt-6">
      <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500">Notes on the math</h2>
      <ol className="space-y-2 text-[13px] leading-relaxed text-stone-500">
        {notes.map((n, i) => <li key={i} id={`fn${i + 1}`} className="scroll-mt-20"><span className="mr-1 font-semibold text-stone-700">{i + 1}.</span>{n}</li>)}
      </ol>
      <p className="pt-2 text-xs text-stone-400">Prepared Nov 29, 2026 from HPG herd records, AAA data and 2022–2026 sale results.</p>
    </section>
  );
}
