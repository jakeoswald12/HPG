"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { applyFilters, defaultFilters, type Filters, type HA } from "@/lib/analytics";
import { breedRefs, herdAnalytics, peek } from "@/lib/preload";
import { RangeSlider, Seg } from "@/components/viz/core";
import { BOARDS, SECTIONS, type BoardProps } from "@/components/analytics/boards";

export default function AnalyticsPage() {
  return <Suspense fallback={<div className="p-6">Loading…</div>}><Analytics /></Suspense>;
}

function Analytics() {
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams();
  const board = sp.get("d") ?? "trend";
  // Herd data comes from the app-wide cache: instant after the first load, refreshed quietly in the background.
  const startFilters = (rows: HA[] | undefined) => {
    const ys = (rows ?? []).filter((a) => a.herd && a.year).map((a) => a.year!);
    return ys.length ? defaultFilters(Math.max(Math.min(...ys), 2005), Math.max(...ys)) : null;
  };
  const [all, setAll] = useState<HA[] | null>(() => peek<HA[]>("herdAnalytics") ?? null);
  const [refs, setRefs] = useState<Record<string, Record<string, number>>>(() => peek("breedRefs") ?? {});
  const [f, setF] = useState<Filters | null>(() => startFilters(peek<HA[]>("herdAnalytics")));
  useEffect(() => {
    Promise.all([herdAnalytics(), breedRefs()]).then(([rows, r]) => {
      setAll(rows); setRefs(r);
      setF((cur) => cur ?? startFilters(rows));
    });
  }, []);
  const herd = useMemo(() => (all ?? []).filter((a) => a.herd), [all]);
  const rows = useMemo(() => (all && f ? applyFilters(all, f) : []), [all, f]);
  const byId = useMemo(() => new Map((all ?? []).map((a) => [a.id, a])), [all]);
  const years = herd.filter((a) => a.year).map((a) => a.year!);
  const minY = years.length ? Math.min(...years) : 2000, maxY = years.length ? Math.max(...years) : 2026;
  const sires = useMemo(() => {
    const c = new Map<string, number>(); rows.forEach((a) => a.sire_id && c.set(a.sire_id, (c.get(a.sire_id) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([id, n]) => ({ id, n, label: byId.get(id)?.name ?? "Unknown sire" }));
  }, [rows, byId]);
  const go = (k: string) => { const q = new URLSearchParams(sp.toString()); q.set("d", k); router.replace(`${path}?${q}`, { scroll: false }); };

  if (!all || !f) return <div className="p-6">Loading the herd…</div>;
  if (!herd.length) return <div className="mx-auto w-full max-w-[1800px] px-4 md:px-5 py-6 md:py-8"><div className="card">No herd data yet. Load the AAA export from Herd → Load data, or wait for the weekly AAA refresh.</div></div>;
  const Board = BOARDS[board]?.C ?? BOARDS.trend.C;
  const props: BoardProps = { rows, herd, all, byId, refs, filters: f, setFilters: setF, open: (id) => router.push(`/animals/${id}`) };
  const asOf = herd.map((a) => a.eval_as_of).filter(Boolean).sort().pop();

  return (
    <div className="mx-auto w-full max-w-[1800px] flex gap-4 px-4 md:px-5 py-6 md:py-8">
      <aside className="no-print hidden w-56 shrink-0 lg:block">
        <div className="sticky top-16 space-y-4 md:top-6">
          {SECTIONS.map((s) => (
            <div key={s.label}>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{s.label}</div>
              {s.boards.map((k) => (
                <button key={k} type="button" onClick={() => go(k)}
                  className={`block w-full rounded-md px-2 py-1.5 text-left text-sm ${board === k ? "bg-sel text-white" : "text-stone-700 hover:bg-stone-100"}`}>{BOARDS[k].title}</button>
              ))}
            </div>
          ))}
        </div>
      </aside>
      <div className="min-w-0 flex-1 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="h1">{BOARDS[board]?.title ?? "Analytics"}</h1>
            <div className="text-sm text-stone-500">{BOARDS[board]?.blurb} · AAA data as of {asOf ?? "—"}</div>
          </div>
          <select className="input w-full sm:w-64 lg:hidden" value={board} onChange={(e) => go(e.target.value)}>
            {SECTIONS.map((s) => <optgroup key={s.label} label={s.label}>{s.boards.map((k) => <option key={k} value={k}>{BOARDS[k].title}</option>)}</optgroup>)}
          </select>
        </div>
        {!BOARDS[board]?.ownFilters && (
          <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-stone-200 bg-white p-3">
            <RangeSlider label="Born" min={minY} max={maxY} value={f.years} onChange={(v) => setF({ ...f, years: v })} />
            <div className="flex gap-1">
              {[["All", minY], ["Last 10 yr", maxY - 9], ["Last 5 yr", maxY - 4]].map(([l, a]) => (
                <button key={l} type="button" className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs hover:bg-stone-50" onClick={() => setF({ ...f, years: [Math.max(minY, a as number), maxY] })}>{l}</button>
              ))}
            </div>
            <Seg value={f.sex} onChange={(v) => setF({ ...f, sex: v })} options={[{ key: "all", label: "All" }, { key: "bull", label: "Bulls" }, { key: "female", label: "Females" }]} />
            <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value as Filters["owner"] })}>
              <option value="all">Everything HPG raised</option><option value="current">Still owned by HPG</option><option value="gone">Sold / transferred</option>
            </select>
            <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={f.season} onChange={(e) => setF({ ...f, season: e.target.value as Filters["season"] })}>
              <option value="all">Spring + fall calves</option><option value="spring">Spring born (Jan–Jun)</option><option value="fall">Fall born (Jul–Dec)</option>
            </select>
            <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={f.genomic} onChange={(e) => setF({ ...f, genomic: e.target.value as Filters["genomic"] })}>
              <option value="any">Genomic or not</option><option value="yes">Genomic-tested only</option><option value="no">Not genomic-tested</option>
            </select>
            <select className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value={f.assn} onChange={(e) => setF({ ...f, assn: e.target.value as Filters["assn"] })}>
              <option value="AAA">Registered Angus</option><option value="all">Include BIR / other</option>
            </select>
            <select className="max-w-56 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm" value="" onChange={(e) => e.target.value && setF({ ...f, sires: [...new Set([...f.sires, e.target.value])] })}>
              <option value="">Sire: any</option>{sires.map((s) => <option key={s.id} value={s.id}>{s.label} ({s.n})</option>)}
            </select>
            {f.sires.map((id) => <button key={id} type="button" className="rounded-lg bg-stone-900 px-2.5 py-1 text-xs text-white" onClick={() => setF({ ...f, sires: f.sires.filter((x) => x !== id) })}>{byId.get(id)?.name ?? "sire"} ✕</button>)}
            <span className="ml-auto text-sm text-stone-500">{rows.length.toLocaleString()} animals</span>
            <button type="button" className="text-xs text-stone-500 underline" onClick={() => setF(defaultFilters(Math.max(minY, 2005), maxY))}>Reset</button>
          </div>
        )}
        <Board {...props} />
      </div>
    </div>
  );
}
