"use client";
import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { ACTUAL_2026, LEVERS, MARKET_LABEL, YEARS, baseline, leverValue, withChanges, type LeverKey, type Market } from "@/lib/insights/projection";
import { Figure, Fn, Toggle, k$ } from "./ui";

const M$ = (n: number) => `$${(n / 1e6).toFixed(2)}M`;

/** Interactive "current path vs. with the changes" revenue projection, 2027–2030. */
export default function Projection({ levers, fn, market = true }: { levers: LeverKey[]; fn: number; market?: boolean }) {
  const [on, setOn] = useState<LeverKey[]>(levers);
  const [m, setM] = useState<Market>("holds");
  const [open, setOpen] = useState<LeverKey | null>(null);
  const toggle = (k: LeverKey) => setOn((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));

  const rows = YEARS.map((y) => ({ y, base: baseline(y, m), up: withChanges(y, m, on), lo: withChanges(y, m, on, 0.6), hi: withChanges(y, m, on, 1.4) }));
  const max = Math.max(ACTUAL_2026, ...rows.map((r) => r.hi)) * 1.05;
  const last = rows[rows.length - 1];
  const total = rows.reduce((s, r) => s + (r.up - r.base), 0);
  const pctUp = ((last.up / last.base - 1) * 100).toFixed(0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Tile v={M$(rows[0].base)} l="Projected 2027 sale" s={`${170} bulls · same either way`} />
        <Tile v={M$(last.base)} l="2030, no changes" s={MARKET_LABEL[m].toLowerCase()} />
        <Tile v={M$(last.up)} l="2030, with changes" s={`+${pctUp}% a year from then on`} tone="up" />
        <Tile v={`+${k$(total)}`} l="Extra, 2027–2030" s={`likely ${k$(total * 0.6)}–${k$(total * 1.4)}`} tone="up" />
      </div>

      <Figure title="Sale gross: current path vs. with the changes"
        actions={market ? <Toggle value={m} onChange={setM} options={[{ key: "cools", label: "Cools" }, { key: "holds", label: "Holds" }, { key: "climbs", label: "Climbs" }]} /> : undefined}
        note={<>Gray = keep doing what you&apos;re doing. Red = with the changes checked below; the thin line shows the likely range. {market ? "Use the buttons to try a cooler or hotter cattle market." : "Assumes cattle prices hold at 2026 levels."}<Fn n={fn} /></>}>
        <div className="flex items-end gap-2 sm:gap-4" style={{ height: 210 }}>
          <Col year="2026" sub="actual" a={ACTUAL_2026} max={max} />
          {rows.map((r) => <Col key={r.y} year={String(r.y)} a={r.base} b={r.up} lo={r.lo} hi={r.hi} max={max} />)}
        </div>
        <div className="rounded-xl bg-amber-50 p-3 text-[13px] leading-snug text-amber-900">
          <b>Why 2027 and 2028 don&apos;t move:</b> those bulls are already born or already bred. Sire picks, culling and calving changes made this winter and spring first sell in February 2029.
        </div>
      </Figure>

      <div className="space-y-2">
        <div className="text-sm font-semibold text-stone-700">Turn changes on or off — the chart updates</div>
        {levers.map((k) => {
          const L = LEVERS[k];
          const sel = on.includes(k);
          return (
            <div key={k} className={`rounded-2xl border bg-white transition ${sel ? "border-brand-200" : "border-stone-200"}`}>
              <div className="flex items-center gap-3 p-3">
                <button type="button" onClick={() => toggle(k)} aria-pressed={sel}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${sel ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white"}`}>{sel && <Check className="h-4 w-4" />}</button>
                <button type="button" onClick={() => toggle(k)} className="min-w-0 flex-1 text-left">
                  <div className={`text-[15px] font-semibold ${sel ? "text-stone-900" : "text-stone-500"}`}>{L.label}</div>
                  <div className="text-xs text-stone-500">Starts with the 2029 sale</div>
                </button>
                <div className="text-right"><div className={`text-[15px] font-bold tabular-nums ${sel ? "text-emerald-700" : "text-stone-400"}`}>+{k$(leverValue(k, 2030, m))}</div><div className="text-[11px] text-stone-400">a year</div></div>
                <button type="button" onClick={() => setOpen(open === k ? null : k)} aria-label="Details" className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"><ChevronDown className={`h-5 w-5 transition ${open === k ? "rotate-180" : ""}`} /></button>
              </div>
              {open === k && <div className="space-y-1.5 border-t border-stone-100 px-4 py-3 text-[13px] leading-snug text-stone-600"><p><b className="text-stone-800">The change:</b> {L.what}</p><p><b className="text-stone-800">The math:</b> {L.why}</p></div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Tile({ v, l, s, tone }: { v: string; l: string; s: string; tone?: "up" }) {
  return (
    <div className="rounded-2xl border border-stone-200/80 bg-white p-3.5">
      <div className={`text-[22px] font-bold leading-none tabular-nums ${tone === "up" ? "text-emerald-700" : "text-stone-900"}`}>{v}</div>
      <div className="mt-1.5 text-[13px] font-medium text-stone-700">{l}</div>
      <div className="text-[11px] text-stone-500">{s}</div>
    </div>
  );
}

function Col({ year, sub, a, b, lo, hi, max }: { year: string; sub?: string; a: number; b?: number; lo?: number; hi?: number; max: number }) {
  const h = (v: number) => `${(v / max) * 100}%`;
  const d = b != null ? b - a : 0;
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <div className="mb-1 h-4 text-center text-[11px] font-bold tabular-nums text-emerald-700 sm:text-xs">{d > 1000 ? `+${k$(d)}` : ""}</div>
      <div className="relative flex min-h-0 flex-1 items-end justify-center gap-[3px]">
        <div className="w-1/2 max-w-[28px] rounded-t-md bg-stone-300" style={{ height: h(a) }} title={k$(a)} />
        {b != null && (
          <div className="relative w-1/2 max-w-[28px] rounded-t-md bg-brand-600" style={{ height: h(b) }} title={k$(b)}>
            {lo != null && hi != null && hi - lo > 1000 && <span className="absolute left-1/2 w-0.5 -translate-x-1/2 bg-stone-800/60" style={{ bottom: `${((lo - b) / b) * 100 + 100}%`, height: `${((hi - lo) / b) * 100}%` }} />}
          </div>
        )}
      </div>
      <div className="mt-1.5 border-t border-stone-200 pt-1 text-center text-[11px] leading-tight text-stone-600 sm:text-xs">{year}<div className="text-stone-400">{sub ?? k$(b ?? a)}</div></div>
    </div>
  );
}
