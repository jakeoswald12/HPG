"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Baby, Beef, Check, HeartHandshake, Leaf, Scale, Search, SlidersHorizontal, Smile, X } from "lucide-react";
import BullCard from "@/components/BullCard";
import { matchScore, PRIORITIES, titleCase, type Bull, type PriorityKey, type Weights } from "@/lib/bulls";
import { track } from "@/lib/track";

type Prefs = { weights: Weights; breed: "any" | "Angus" | "SimAngus"; heifers: boolean | null };
const KEY = "hp_prefs";
const ICONS: Record<PriorityKey, typeof Baby> = { calving: Baby, growth: Scale, maternal: HeartHandshake, carcass: Beef, docility: Smile, efficiency: Leaf };
const LEVELS = ["", "A little", "Somewhat", "Important", "Very important", "Must have"];

export default function BullFinder({ bulls }: { bulls: Bull[] }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [step, setStep] = useState<number | null>(null); // null = results
  const [draft, setDraft] = useState<Prefs>({ weights: {}, breed: "any", heifers: null });
  const [sort, setSort] = useState<"match" | "lot" | "young" | "growth" | "calving">("match");
  const [q, setQ] = useState("");
  const [sire, setSire] = useState("");
  const [breed, setBreed] = useState<"any" | "Angus" | "SimAngus">("any");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let saved: Prefs | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { /* */ }
    if (saved) { setPrefs(saved); setDraft(saved); setBreed(saved.breed); }
    if (sp.get("sire")) { setSire(sp.get("sire")!); setStep(null); setLoaded(true); return; }
    setStep(sp.get("start") && !saved ? 0 : sp.get("edit") ? 0 : saved ? null : 0);
    setLoaded(true);
  }, [sp]);

  const selected = (Object.keys(draft.weights) as PriorityKey[]).filter((k) => (draft.weights[k] ?? 0) > 0);

  function finish() {
    const w = { ...draft.weights };
    if (draft.heifers) w.calving = Math.max(w.calving ?? 0, 4);
    const p = { ...draft, weights: w };
    setPrefs(p); setBreed(p.breed); setSort("match"); setStep(null);
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* */ }
    track("prefs", { meta: p });
    router.replace("/bulls", { scroll: false });
    scrollTo({ top: 0, behavior: "smooth" });
  }

  const sires = useMemo(() => {
    const m = new Map<string, number>();
    bulls.forEach((b) => b.sire && m.set(titleCase(b.sire), (m.get(titleCase(b.sire)) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [bulls]);

  const scored = useMemo(() => bulls.map((b) => ({ b, m: prefs ? matchScore(b, prefs.weights) : 0 })), [bulls, prefs]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let r = scored.filter(({ b }) =>
      (breed === "any" || b.breed === breed) &&
      (!sire || titleCase(b.sire) === sire) &&
      (!needle || `${b.lot} ${b.name} ${b.sire} ${b.mgs} ${b.reg}`.toLowerCase().includes(needle)));
    const by = {
      match: (a: typeof r[0], c: typeof r[0]) => c.m - a.m || Number(a.b.lot) - Number(c.b.lot),
      lot: (a: typeof r[0], c: typeof r[0]) => a.b.seq.localeCompare(c.b.seq),
      young: (a: typeof r[0], c: typeof r[0]) => (c.b.birth ?? "").localeCompare(a.b.birth ?? ""),
      growth: (a: typeof r[0], c: typeof r[0]) => (a.b.pct?.YW ?? 101) - (c.b.pct?.YW ?? 101),
      calving: (a: typeof r[0], c: typeof r[0]) => (a.b.pct?.CED ?? 101) - (c.b.pct?.CED ?? 101),
    }[prefs || sort !== "match" ? sort : "lot"];
    r = [...r].sort(by);
    return r;
  }, [scored, q, sire, breed, sort, prefs]);

  useEffect(() => {
    if (step === null && prefs && loaded) track("results", { meta: { top: shown.slice(0, 12).map((x) => x.b.lot), sort, breed, sire: sire || undefined } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, prefs, sort, breed, sire, loaded]);

  if (!loaded) return <div className="h-[70vh]" />;

  /* ---------- Questions ---------- */
  if (step !== null) return (
    <section className="container-x flex min-h-[calc(100svh-72px)] flex-col py-10 sm:py-16">
      <div className="mb-10 flex items-center justify-between">
        <div className="flex gap-1.5">{[0, 1, 2].map((i) => <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${i <= step ? "w-10 bg-oxblood" : "w-6 bg-hide"}`} />)}</div>
        <button onClick={() => { setStep(null); track("click", { title: "finder_skip", meta: { step } }); }} className="text-[14px] font-semibold text-dust hover:text-ink">Skip — show me every bull</button>
      </div>
      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div key="s0" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.4 }}>
            <p className="eyebrow">Question 1 of 3</p>
            <h1 className="mt-3 max-w-3xl font-display text-[40px] leading-[1.05] sm:text-[56px]">What matters most in your next bull?</h1>
            <p className="mt-3 text-[17px] text-soil">Pick as many as you like.</p>
            <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {PRIORITIES.map((p) => {
                const on = (draft.weights[p.key] ?? 0) > 0; const Icon = ICONS[p.key];
                return (
                  <button key={p.key} onClick={() => setDraft((d) => ({ ...d, weights: { ...d.weights, [p.key]: on ? 0 : 3 } }))}
                    className={`group relative flex items-start gap-4 rounded-3xl border-2 p-5 text-left transition duration-300 ${on ? "border-oxblood bg-oxblood/[0.04]" : "border-ink/10 bg-white hover:border-ink/25"}`}>
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition ${on ? "bg-oxblood text-white" : "bg-bone text-soil"}`}><Icon size={24} /></span>
                    <span><span className="block text-[17px] font-bold text-ink">{p.label}</span><span className="mt-0.5 block text-[14px] text-dust">{p.blurb}</span></span>
                    <span className={`absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${on ? "border-oxblood bg-oxblood text-white" : "border-ink/15"}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
        {step === 1 && (
          <motion.div key="s1" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.4 }}>
            <p className="eyebrow">Question 2 of 3</p>
            <h1 className="mt-3 max-w-3xl font-display text-[40px] leading-[1.05] sm:text-[56px]">How much does each one matter?</h1>
            <div className="mt-10 grid max-w-3xl gap-4">
              {selected.map((k) => {
                const p = PRIORITIES.find((x) => x.key === k)!; const v = draft.weights[k] ?? 3; const Icon = ICONS[k];
                return (
                  <div key={k} className="card p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-3 text-[17px] font-bold"><Icon size={22} className="text-oxblood" /> {p.label}</span>
                      <span className="rounded-full bg-bone px-3 py-1 text-[13px] font-semibold text-soil">{LEVELS[v]}</span>
                    </div>
                    <input type="range" min={1} max={5} step={1} value={v} aria-label={`${p.label} importance`}
                      onChange={(e) => setDraft((d) => ({ ...d, weights: { ...d.weights, [k]: Number(e.target.value) } }))}
                      className="slider mt-5 w-full" style={{ ["--p" as string]: `${((v - 1) / 4) * 100}%` }} />
                    <div className="mt-2 flex justify-between text-[12px] text-dust">{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n === v ? "font-bold text-oxblood" : ""}>{n}</span>)}</div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
        {step === 2 && (
          <motion.div key="s2" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.4 }}>
            <p className="eyebrow">Question 3 of 3</p>
            <h1 className="mt-3 max-w-3xl font-display text-[40px] leading-[1.05] sm:text-[56px]">A little about your herd.</h1>
            <div className="mt-10 grid max-w-3xl gap-8">
              <div>
                <p className="text-[17px] font-bold">Which breed are you after?</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {([["any", "Either one"], ["Angus", "Angus"], ["SimAngus", "SimAngus"]] as const).map(([v, l]) => (
                    <button key={v} onClick={() => setDraft((d) => ({ ...d, breed: v }))} className={`rounded-full border-2 px-5 py-3 text-[15px] font-semibold transition ${draft.breed === v ? "border-ink bg-ink text-white" : "border-ink/10 bg-white hover:border-ink/30"}`}>{l}</button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[17px] font-bold">Will he be bred to first-calf heifers?</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {([[true, "Yes, heifers"], [false, "No, mature cows"], [null, "Some of both"]] as const).map(([v, l]) => (
                    <button key={String(v)} onClick={() => setDraft((d) => ({ ...d, heifers: v }))} className={`rounded-full border-2 px-5 py-3 text-[15px] font-semibold transition ${draft.heifers === v ? "border-ink bg-ink text-white" : "border-ink/10 bg-white hover:border-ink/30"}`}>{l}</button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="sticky bottom-0 mt-auto flex items-center justify-between gap-3 bg-gradient-to-t from-paper via-paper to-transparent pb-4 pt-10">
        <button onClick={() => setStep((s) => Math.max(0, (s ?? 0) - 1))} className={`btn-ghost ${step === 0 ? "invisible" : ""}`}><ArrowLeft size={18} /> Back</button>
        <button disabled={step === 0 && selected.length === 0} onClick={() => (step === 2 ? finish() : setStep((s) => (s ?? 0) + (step === 0 && selected.length === 0 ? 2 : 1)))} className="btn !min-h-14 !px-8">
          {step === 2 ? "Show my bulls" : "Next"} <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );

  /* ---------- Results ---------- */
  const top = prefs && sort === "match" && !q && !sire ? shown.slice(0, 6) : [];
  const rest = top.length ? shown.slice(6) : shown;
  return (
    <section className="container-x py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">{bulls.length} bulls in the offering</p>
          <h1 className="mt-3 font-display text-[40px] leading-[1.05] sm:text-[54px]">{prefs ? "Picked for your herd" : "Every bull in the sale"}</h1>
          {prefs && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {(Object.entries(prefs.weights) as [PriorityKey, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                <span key={k} className="rounded-full bg-bone px-3 py-1.5 text-[13px] font-semibold text-soil">{PRIORITIES.find((p) => p.key === k)?.label} · {LEVELS[v]}</span>
              ))}
              <button onClick={() => { setStep(0); track("click", { title: "edit_prefs" }); }} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-oxblood hover:bg-oxblood/5"><SlidersHorizontal size={14} /> Change</button>
            </div>
          )}
        </div>
        {!prefs && <button onClick={() => setStep(0)} className="btn"><SlidersHorizontal size={18} /> Match bulls to my herd</button>}
      </div>

      {/* Filters */}
      <div className="sticky top-[72px] z-30 -mx-5 mt-8 border-y border-ink/[0.06] bg-paper/90 px-5 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border sm:px-3">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          <label className="relative flex min-w-[180px] flex-1 items-center">
            <Search size={17} className="pointer-events-none absolute left-3.5 text-dust" />
            <input value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => q && track("search", { meta: { q } })} placeholder="Lot, name or sire" className="h-11 w-full rounded-full border border-ink/10 bg-white pl-10 pr-9 text-[15px] outline-none focus:border-oxblood/40" />
            {q && <button onClick={() => setQ("")} className="absolute right-3 text-dust"><X size={16} /></button>}
          </label>
          <select value={breed} onChange={(e) => { setBreed(e.target.value as typeof breed); track("filter", { meta: { breed: e.target.value } }); }} className="h-11 rounded-full border border-ink/10 bg-white px-4 text-[14px] font-semibold outline-none">
            <option value="any">All breeds</option><option value="Angus">Angus</option><option value="SimAngus">SimAngus</option>
          </select>
          <select value={sire} onChange={(e) => { setSire(e.target.value); track("filter", { meta: { sire: e.target.value } }); }} className="h-11 max-w-[220px] rounded-full border border-ink/10 bg-white px-4 text-[14px] font-semibold outline-none">
            <option value="">All sires</option>{sires.map(([s, n]) => <option key={s} value={s}>{s} ({n})</option>)}
          </select>
          <select value={sort} onChange={(e) => { setSort(e.target.value as typeof sort); track("sort", { meta: { sort: e.target.value } }); }} className="h-11 rounded-full border border-ink/10 bg-white px-4 text-[14px] font-semibold outline-none">
            {prefs && <option value="match">Best match</option>}<option value="lot">Sale order</option><option value="young">Youngest</option><option value="calving">Calving ease</option><option value="growth">Growth</option>
          </select>
        </div>
      </div>

      {top.length > 0 && (
        <div className="mt-10">
          <h2 className="font-display text-[26px]">Your top matches</h2>
          <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {top.map(({ b, m }, i) => (
              <motion.div key={b.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                <BullCard bull={b} match={m} source="finder_top" index={i} />
              </motion.div>
            ))}
          </div>
          <h2 className="mt-16 font-display text-[26px]">More bulls, best match first</h2>
        </div>
      )}
      <div className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${top.length ? "mt-5" : "mt-8"}`}>
        {rest.map(({ b, m }, i) => <BullCard key={b.id} bull={b} match={prefs ? m : undefined} source={prefs ? "finder_grid" : "catalog_grid"} index={i + top.length} compact />)}
      </div>
      {shown.length === 0 && <p className="py-20 text-center text-[17px] text-dust">No bulls match those filters.</p>}
    </section>
  );
}
