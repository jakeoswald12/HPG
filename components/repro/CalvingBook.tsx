"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Mic, Plus, Search, Trash2 } from "lucide-react";
import { useCached } from "@/lib/cache";
import { cachedHerd, onHerd, refreshHerd, type HerdRow } from "@/lib/animals";
import { deleteRow, reproData, saveRecords, type Repro } from "@/lib/breeding";
import {
  WEAN_MAX_DAYS, WEAN_MIN_DAYS, addDays, adj205, cowSeason, day, daysBetween, eventSeasonKey, seasonKey, seasonRange, todayISO, weekOf, type Calving, type Sire,
} from "@/lib/repro";
import { AaaPanel, Card, PendingBanner, Pill, SeasonPicker, Stat, WeekBars } from "@/components/repro/ui";
import { BookBox, PAGE_SIZE, usePage } from "@/components/repro/BookBox";

/* Calving book and weaning weights. Due dates come from the breeding book; each calf born is checked against the
   cow's services so a doubtful sire gets flagged for a DNA parentage test. */

/** Default season: the one being calved, or the next one coming. */
function defaultSeason(t = todayISO()) {
  const m = +t.slice(5, 7), y = +t.slice(0, 4);
  if (m >= 11) return seasonKey("spring", y + 1);
  if (m <= 5) return seasonKey("spring", y);
  return seasonKey("fall", y);
}

type Calf = { key: string; calving?: Calving; animal?: HerdRow; dam_id: string | null; tag: string | null; born: string; sex: string | null; bw: number | null; sire: string | null; pending: boolean };

export type CalfMode = "calving" | "weaning";

export default function CalvingBook({ head, mode, onMode }: { head: ReactNode; mode: CalfMode; onMode: (m: CalfMode) => void }) {
  const data = useCached("repro", () => reproData());
  const [herd, setHerd] = useState<HerdRow[] | null>(() => cachedHerd());
  useEffect(() => { const off = onHerd(setHerd); refreshHerd().then(setHerd); return off; }, []);
  const [season, setSeason] = useState(defaultSeason);
  const [week, setWeek] = useState<string | null>(null);
  const [calfView, setCalfView] = useState<"due" | "book">("due");
  const view: "due" | "book" | "wean" = mode === "weaning" ? "wean" : calfView;
  const setView = (v: "due" | "book" | "wean") => { if (v === "wean") onMode("weaning"); else { setCalfView(v); onMode("calving"); } };
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [page, setPage] = usePage(`${season}|${week}|${q}|${view}`);

  const sires = useMemo(() => new Map((data?.sires ?? []).map((s) => [s.id, s])), [data]);
  const herdById = useMemo(() => new Map((herd ?? []).map((h) => [h.id, h])), [herd]);
  const [from, to] = seasonRange(season);
  const seasons = useMemo(() => {
    const y = +todayISO().slice(0, 4);
    const s = new Set<string>([defaultSeason(), ...[y - 1, y, y + 1].flatMap((yy) => [seasonKey("spring", yy), seasonKey("fall", yy)])]);
    (data?.events ?? []).forEach((e) => s.add(eventSeasonKey(e, sires)));
    return [...s].filter((k) => seasonRange(k)[0] <= addDays(todayISO(), 400)).sort((a, b) => seasonRange(b)[0].localeCompare(seasonRange(a)[0]));
  }, [data, sires]);

  // Expected: every cow with a due date this season (from the breeding book).
  const expected = useMemo(() => {
    if (!data) return [];
    const ids = new Set(data.events.filter((e) => eventSeasonKey(e, sires) === season).map((e) => e.cow_id));
    data.calvings.filter((c) => c.born_on >= from && c.born_on <= to).forEach((c) => ids.add(c.dam_id));
    return [...ids].map((id) => cowSeason(id, season, data.events, data.calvings, sires)).filter((s) => s.state !== "open" && (s.due || s.calving));
  }, [data, season, sires, from, to]);

  // Calves born this season: the calving book, plus calves already registered at AAA (in the herd list) with no calving record.
  const calves = useMemo<Calf[]>(() => {
    if (!data || !herd) return [];
    const book = data.calvings.filter((c) => c.born_on >= from && c.born_on <= to);
    const linked = new Set(book.map((c) => c.calf_animal_id).filter(Boolean));
    const fromBook: Calf[] = book.map((c) => ({ key: "c:" + c.id, calving: c, dam_id: c.dam_id, tag: c.calf_tag, born: c.born_on, sex: c.sex, bw: c.birth_wt, sire: c.sire_id ? sires.get(c.sire_id)?.name ?? null : null, pending: c.status === "pending" }));
    const reg: Calf[] = herd.filter((h) => h.status !== "reference" && h.birth_date && h.birth_date >= from && h.birth_date <= to && h.dam_id && !linked.has(h.id))
      .map((h) => ({ key: "a:" + h.id, animal: h, dam_id: h.dam_id, tag: h.tattoo, born: h.birth_date!, sex: h.sex === "female" ? "heifer" : h.sex, bw: null, sire: h.sire_label ?? h.sire_name, pending: false }));
    return [...fromBook, ...reg].sort((a, b) => b.born.localeCompare(a.born));
  }, [data, herd, from, to, sires]);

  if (!data || !herd) return <div className="p-6 text-stone-500">Loading the calving book…</div>;
  const today = todayISO();
  const calvedIds = new Set(calves.map((c) => c.dam_id));
  const still = expected.filter((s) => s.state !== "calved" && !calvedIds.has(s.cow_id) && s.due);
  const soon = still.filter((s) => daysBetween(today, s.due!) <= 14).sort((a, b) => a.due!.localeCompare(b.due!));
  const dna = data.calvings.filter((c) => c.born_on >= from && c.born_on <= to && c.sire_check === "check");
  const weanOf = (c: Calf) => data.weanings.filter((w) => (c.calving && w.calving_id === c.calving.id) || (c.animal && w.calf_animal_id === c.animal.id)).sort((a, b) => b.weighed_on.localeCompare(a.weighed_on))[0];
  const ready = calves.filter((c) => { const age = daysBetween(c.born, today); return age >= WEAN_MIN_DAYS && age <= WEAN_MAX_DAYS && !weanOf(c); });
  const dueItems = [...expected.filter((s) => s.due).map((s) => ({ due: s.due!, done: s.state === "calved" || calvedIds.has(s.cow_id) }))];
  const tagOf = (id: string | null) => (id ? herdById.get(id)?.tattoo ?? "?" : "?");
  const t = q.trim().toLowerCase();
  const dueShown = still.filter((s) => (!week || weekOf(s.due!) === week) && (!t || tagOf(s.cow_id).toLowerCase().includes(t))).sort((a, b) => a.due!.localeCompare(b.due!));
  const bookShown = calves.filter((c) => !t || [c.tag, tagOf(c.dam_id)].some((x) => (x ?? "").toLowerCase().includes(t)));

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-4 px-4 py-6 md:px-5 md:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-wrap items-center gap-3">{head}</div>
        <SeasonPicker value={season} options={seasons} onChange={(v) => { setSeason(v); setWeek(null); }} />
        {mode === "calving" && <button className={adding ? "btn" : "btn-ghost"} onClick={() => setAdding(!adding)}><Plus className="h-4 w-4" />Log a calf</button>}
      </div>
      <p className="-mt-2 text-sm text-stone-500"><Link href="/" className="inline-flex items-center gap-1 font-medium text-brand-700 underline"><Mic className="h-3.5 w-3.5" />Tell Voice</Link>: &ldquo;4145 had a bull calf this morning, tag 7012, 78 pounds, no help.&rdquo; Or on weigh day: &ldquo;7012 weighed 640, 7015 weighed 598…&rdquo;</p>
      <PendingBanner data={data} tables={["calvings", "weanings"]} label={(b) => (data.calvings.some((c) => c.batch_id === b) ? "Calvings" : "Weaning weights")} />
      {adding && mode === "calving" && <LogCalf herd={herd} sires={data.sires} onDone={() => setAdding(false)} />}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Expected" value={expected.length} sub="from the breeding book" />
        <Stat label="Calved" value={calves.length} on={view === "book"} onClick={() => setView("book")} />
        <Stat label="Still to calve" value={still.length} on={view === "due"} onClick={() => setView("due")} />
        <Stat label="Due in 2 weeks" value={soon.length} tone={soon.length ? "warn" : undefined} on={view === "due"} onClick={() => setView("due")} />
        <Stat label="Sire to check" value={dna.length} sub="DNA parentage" tone={dna.length ? "warn" : undefined} on={view === "book"} onClick={() => setView("book")} />
        <Stat label="Ready to wean" value={ready.length} sub={`${WEAN_MIN_DAYS}–${WEAN_MAX_DAYS} days old, no weight`} on={view === "wean"} onClick={() => setView("wean")} />
      </div>

      <Card title="Calving by week" right={<span className="text-xs text-stone-500">Red = still due · gray = calved</span>}>
        <WeekBars items={dueItems} from={from} to={to} picked={week} onPick={(w) => { setWeek(w); setView("due"); }} />
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        {mode === "calving" && ([["due", `Still to calve (${still.length})`], ["book", `Calving book (${calves.length})`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setView(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === k ? "bg-sel text-white" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"}`}>{l}</button>
        ))}
        <div className="relative ml-auto"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" /><input className="input min-h-9 w-44 py-1 pl-8 text-sm" placeholder="Tag" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>

      {view === "due" && (
        <Card title={week ? `Due the week of ${day(week)}` : "Still to calve"} right={week ? <button className="text-sm underline" onClick={() => setWeek(null)}>All weeks</button> : undefined}>
          <BookBox resetKey={`${season}|${week}|${q}|${page}`} page={page} total={dueShown.length} onPage={setPage} noun="cows">
            <table className="grid-t">
              <thead><tr><th>Cow</th><th>Due</th><th className="text-right">Days</th><th>Likely sire</th><th>How we know</th><th /></tr></thead>
              <tbody>{dueShown.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((s) => {
                const d = daysBetween(today, s.due!);
                return (
                  <tr key={s.cow_id}>
                    <td><Link className="font-bold underline decoration-stone-300" href={`/animals/${s.cow_id}`}>{tagOf(s.cow_id)}</Link> <span className="text-xs text-stone-500">{(herdById.get(s.cow_id)?.name ?? "").replace(/^High ?Point /i, "")}</span></td>
                    <td className="font-semibold">{day(s.due)}</td>
                    <td className="text-right tabular-nums">{d < 0 ? <Pill tone="red">{-d} over</Pill> : d === 0 ? <Pill tone="amber">Today</Pill> : d}</td>
                    <td className="max-w-56 truncate">{s.likelySire ? sires.get(s.likelySire)?.name : "—"}</td>
                    <td className="text-xs text-stone-500">{s.state === "confirmed" ? <Pill tone="green">Preg checked</Pill> : s.state === "exposed" ? "With the bull (no date seen)" : s.likelyService?.kind === "ai" ? "AI date" : "Seen bred"}{s.services.length > 1 ? ` · ${s.services.length} services` : ""}</td>
                    <td className="text-right"><QuickCalf cowId={s.cow_id} cowTag={tagOf(s.cow_id)} /></td>
                  </tr>);
              })}
              {!still.length && <tr><td colSpan={6} className="py-6 text-center text-stone-500">{expected.length ? "Everyone on the book has calved." : "No due dates for this season yet. They come from the Breeding page."}</td></tr>}
              </tbody>
            </table>
          </BookBox>
        </Card>
      )}

      {view === "book" && (
        <Card title="Calving book">
          <BookBox resetKey={`${season}|${q}|${page}`} page={page} total={bookShown.length} onPage={setPage} noun="calves">
            <table className="grid-t">
              <thead><tr><th>Born</th><th>Cow</th><th>Calf tag</th><th>Sex</th><th className="text-right">BW</th><th>Ease</th><th>Sire</th><th>AAA</th><th /></tr></thead>
              <tbody>{bookShown.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((c) => (
                <tr key={c.key} className={c.pending ? "outline-1 -outline-offset-1 outline-dashed outline-amber-400" : ""}>
                  <td className="whitespace-nowrap">{day(c.born)}</td>
                  <td>{c.dam_id ? <Link className="font-semibold underline decoration-stone-300" href={`/animals/${c.dam_id}`}>{tagOf(c.dam_id)}</Link> : "—"}</td>
                  <td className="font-semibold">{c.animal ? <Link className="underline" href={`/animals/${c.animal.id}`}>{c.tag ?? "—"}</Link> : c.tag ?? "—"}{c.calving?.dead && <> <Pill tone="red">Dead</Pill></>}{c.calving?.twin && <> <Pill>Twin</Pill></>}</td>
                  <td>{c.sex ? c.sex[0].toUpperCase() + c.sex.slice(1) : "—"}</td>
                  <td className="text-right tabular-nums">{c.bw ?? (c.animal ? "" : "—")}</td>
                  <td>{c.calving?.calving_ease ? ["", "Unassisted", "Some help", "Pulled", "C-section", "Abnormal"][c.calving.calving_ease] : ""}</td>
                  <td className="max-w-64 truncate" title={c.calving?.sire_note ?? ""}>{c.sire ?? "—"} {c.calving?.sire_check === "check" && <Pill tone="amber" title={c.calving.sire_note ?? ""}>DNA check</Pill>}{c.calving?.sire_check === "likely" && <Pill title={c.calving.sire_note ?? ""}>Likely</Pill>}</td>
                  <td>{c.calving?.aaa_sent_at ? <Pill tone="green">Sent</Pill> : c.animal ? <span className="text-xs text-stone-400">Registered</span> : <span className="text-xs text-stone-400">Not yet</span>}</td>
                  <td className="text-right">{c.calving && !c.calving.aaa_sent_at && <button title="Delete" className="rounded p-1 text-stone-400 hover:text-brand-700" onClick={async () => { if (confirm("Delete this calving record?")) await deleteRow("calvings", c.calving!.id); }}><Trash2 className="h-4 w-4" /></button>}</td>
                </tr>))}
                {!calves.length && <tr><td colSpan={9} className="py-6 text-center text-stone-500">No calves logged for this season yet.</td></tr>}
              </tbody>
            </table>
          </BookBox>
          {dna.length > 0 && <p className="mt-2 text-sm text-amber-900">{dna.length} calf{dna.length === 1 ? "" : "s"} could be out of more than one bull, or don&apos;t fit any breeding date. Pull a DNA sample for parentage before registering.</p>}
        </Card>
      )}

      {view === "wean" && <WeighDay calves={calves.filter((c) => !t || (c.tag ?? "").toLowerCase().includes(t))} weanOf={weanOf} tagOf={tagOf} data={data} page={page} onPage={setPage} />}

      <AaaPanel kind="calving_weaning" season={season} data={data} />
    </div>
  );
}

/* One-tap calving from the due list. */
function QuickCalf({ cowId, cowTag }: { cowId: string; cowTag: string }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ date: todayISO(), tag: "", sex: "", bw: "", ease: "1" });
  const [msg, setMsg] = useState<string | null>(null);
  if (!open) return <button className="btn-ghost min-h-8 px-2.5 text-sm" onClick={() => setOpen(true)}>Calved</button>;
  return (
    <form className="flex flex-wrap items-center justify-end gap-1.5" onSubmit={async (e) => {
      e.preventDefault(); setMsg(null);
      const r = await saveRecords([{ type: "calving", cow_id: cowId, cow: cowTag, date: f.date, calf_tag: f.tag || undefined, calf_sex: (f.sex || undefined) as "bull" | "heifer" | undefined, birth_wt: f.bw ? Number(f.bw) : undefined, calving_ease: Number(f.ease) }]);
      if (r.error || r.problems?.length) setMsg(r.error ?? r.problems!.map((p) => p.error).join(" ")); else setOpen(false);
    }}>
      <input type="date" className="rounded border border-stone-200 px-1 py-0.5 text-sm" value={f.date} max={todayISO()} onChange={(e) => setF({ ...f, date: e.target.value })} />
      <input className="w-16 rounded border border-stone-200 px-1 py-0.5 text-sm" placeholder="Calf tag" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} />
      <select className="rounded border border-stone-200 py-0.5 text-sm" value={f.sex} onChange={(e) => setF({ ...f, sex: e.target.value })}><option value="">Sex</option><option value="bull">Bull</option><option value="heifer">Heifer</option></select>
      <input className="w-14 rounded border border-stone-200 px-1 py-0.5 text-sm" placeholder="BW" inputMode="numeric" value={f.bw} onChange={(e) => setF({ ...f, bw: e.target.value })} />
      <select className="rounded border border-stone-200 py-0.5 text-sm" value={f.ease} onChange={(e) => setF({ ...f, ease: e.target.value })} title="Calving ease"><option value="1">No help</option><option value="2">Some help</option><option value="3">Pulled</option><option value="4">C-section</option><option value="5">Abnormal</option></select>
      <button className="btn min-h-8 px-2.5 text-sm">Save</button>
      <button type="button" className="text-sm text-stone-500 underline" onClick={() => setOpen(false)}>Cancel</button>
      {msg && <span className="w-full text-right text-xs text-brand-700">{msg}</span>}
    </form>
  );
}

function LogCalf({ herd, sires, onDone }: { herd: HerdRow[]; sires: Sire[]; onDone: () => void }) {
  const [f, setF] = useState({ cow: "", date: todayISO(), tag: "", sex: "", bw: "", ease: "1", sire: "", dead: false, twin: false });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tags = useMemo(() => herd.filter((h) => h.sex === "female" && h.current && h.tattoo).map((h) => h.tattoo!), [herd]);
  return (
    <Card title="Log a calf">
      <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setMsg(null);
        const r = await saveRecords([{ type: "calving", cow: f.cow, date: f.date, calf_tag: f.tag || undefined, calf_sex: (f.sex || undefined) as "bull" | "heifer" | "steer" | undefined, birth_wt: f.bw ? Number(f.bw) : undefined, calving_ease: Number(f.ease), dead: f.dead, twin: f.twin, ...(f.sire ? { sire_id: f.sire } : {}) }]);
        setBusy(false);
        if (r.error || r.problems?.length) setMsg(r.error ?? r.problems!.map((p) => p.error).join(" "));
        else { setMsg(`Saved ${f.tag || "the calf"} out of ${f.cow}.`); setF({ ...f, cow: "", tag: "", bw: "", sex: "", sire: "", dead: false, twin: false }); }
      }}>
        <label className="text-sm text-stone-600">Cow tag<input className="input mt-1 w-28" list="cow-tags-c" value={f.cow} onChange={(e) => setF({ ...f, cow: e.target.value })} required autoFocus /></label>
        <datalist id="cow-tags-c">{tags.map((t) => <option key={t} value={t} />)}</datalist>
        <label className="text-sm text-stone-600">Born<input type="date" className="input mt-1" value={f.date} max={todayISO()} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="text-sm text-stone-600">Calf tag<input className="input mt-1 w-28" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} /></label>
        <label className="text-sm text-stone-600">Sex<select className="input mt-1" value={f.sex} onChange={(e) => setF({ ...f, sex: e.target.value })}><option value="">—</option><option value="bull">Bull</option><option value="heifer">Heifer</option><option value="steer">Steer</option></select></label>
        <label className="text-sm text-stone-600">Birth wt<input className="input mt-1 w-24" inputMode="numeric" value={f.bw} onChange={(e) => setF({ ...f, bw: e.target.value })} /></label>
        <label className="text-sm text-stone-600">Calving ease<select className="input mt-1" value={f.ease} onChange={(e) => setF({ ...f, ease: e.target.value })}><option value="1">1 · No help</option><option value="2">2 · Some help</option><option value="3">3 · Pulled</option><option value="4">4 · C-section</option><option value="5">5 · Abnormal</option></select></label>
        <label className="text-sm text-stone-600">Sire<select className="input mt-1 w-56" value={f.sire} onChange={(e) => setF({ ...f, sire: e.target.value })}><option value="">Work it out from breeding records</option>{[...sires].sort((a, b) => a.name.localeCompare(b.name)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="flex min-h-11 items-center gap-1.5 text-sm text-stone-600"><input type="checkbox" checked={f.twin} onChange={(e) => setF({ ...f, twin: e.target.checked })} />Twin</label>
        <label className="flex min-h-11 items-center gap-1.5 text-sm text-stone-600"><input type="checkbox" checked={f.dead} onChange={(e) => setF({ ...f, dead: e.target.checked })} />Dead</label>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Close</button>
      </form>
      {msg && <p className="mt-2 text-sm text-stone-700">{msg}</p>}
    </Card>
  );
}

/* Weigh day: pick the date (and creep or not), then type each calf's weight in its row. */
function WeighDay({ calves, weanOf, tagOf, data, page, onPage }: { calves: Calf[]; weanOf: (c: Calf) => Repro["weanings"][number] | undefined; tagOf: (id: string | null) => string; data: Repro; page: number; onPage: (p: number) => void }) {
  const [date, setDate] = useState(todayISO());
  const [creep, setCreep] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typed = Object.entries(vals).filter(([, v]) => v.trim());
  const weighed = calves.filter((c) => weanOf(c));
  const avgAdj = (() => { const xs = weighed.map((c) => { const w = weanOf(c)!; return adj205(w.weight, c.bw, daysBetween(c.born, w.weighed_on)); }).filter((x): x is number => !!x); return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null; })();
  void data;
  return (
    <Card title="Weaning weights" right={<div className="flex flex-wrap items-center gap-3 text-sm text-stone-600">
      <label>Weighed on <input type="date" className="input ml-1 inline-block min-h-9 w-auto py-1" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="flex items-center gap-1.5"><input type="checkbox" checked={creep} onChange={(e) => setCreep(e.target.checked)} />Creep fed</label>
      {avgAdj && <span>{weighed.length} weighed · avg adj. 205-day <b>{avgAdj} lb</b></span>}
    </div>}>
      <BookBox resetKey={page} page={page} total={calves.length} onPage={onPage} noun="calves">
        <table className="grid-t">
          <thead><tr><th>Calf</th><th>Cow</th><th>Born</th><th className="text-right">Age</th><th>Sex</th><th>Sire</th><th className="text-right">Weight</th><th className="text-right">Adj. 205</th><th /></tr></thead>
          <tbody>{calves.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((c) => {
            const w = weanOf(c); const age = daysBetween(c.born, w?.weighed_on ?? date);
            const v = vals[c.key] ?? ""; const n = Number(v);
            const adj = w ? adj205(w.weight, c.bw, daysBetween(c.born, w.weighed_on)) : n > 150 ? adj205(n, c.bw, age) : null;
            const okAge = age >= WEAN_MIN_DAYS && age <= WEAN_MAX_DAYS;
            return (
              <tr key={c.key} className={w?.status === "pending" ? "outline-1 -outline-offset-1 outline-dashed outline-amber-400" : ""}>
                <td className="font-semibold">{c.tag ?? "—"}</td><td>{tagOf(c.dam_id)}</td><td className="whitespace-nowrap">{day(c.born)}</td>
                <td className={`text-right tabular-nums ${okAge ? "" : "text-stone-400"}`} title={okAge ? "" : `AAA takes weaning weights at ${WEAN_MIN_DAYS}–${WEAN_MAX_DAYS} days`}>{age}d</td>
                <td>{c.sex ? c.sex[0].toUpperCase() : ""}</td><td className="max-w-48 truncate text-xs">{c.sire ?? "—"}</td>
                <td className="text-right">{w ? <span className="tabular-nums">{w.weight} <span className="text-xs text-stone-400">{day(w.weighed_on)}</span>{w.aaa_sent_at && <> <Pill tone="green">Sent</Pill></>}</span>
                  : <input className="w-20 rounded border border-stone-200 px-1.5 py-0.5 text-right tabular-nums" inputMode="numeric" placeholder="lb" value={v} onChange={(e) => setVals({ ...vals, [c.key]: e.target.value })} disabled={!okAge && !v} />}</td>
                <td className="text-right tabular-nums">{adj ?? ""}</td>
                <td className="text-right">{w && !w.aaa_sent_at && <button title="Delete" className="rounded p-1 text-stone-400 hover:text-brand-700" onClick={async () => { if (confirm("Delete this weight?")) await deleteRow("weanings", w.id); }}><Trash2 className="h-4 w-4" /></button>}</td>
              </tr>);
          })}
          {!calves.length && <tr><td colSpan={9} className="py-6 text-center text-stone-500">No calves for this season.</td></tr>}
          </tbody>
        </table>
      </BookBox>
      {typed.length > 0 && <div className="mt-3 flex items-center gap-3">
        <button className="btn" disabled={busy} onClick={async () => {
          setBusy(true); setMsg(null);
          const recs = typed.map(([k, v]) => { const c = calves.find((x) => x.key === k)!; return { type: "weaning" as const, date, weight: Number(v), creep, ...(c.calving ? { calf: c.tag ?? undefined, cow_id: c.dam_id ?? undefined } : { calf_id: c.animal!.id }) }; });
          const r = await saveRecords(recs);
          setBusy(false);
          if (r.error) setMsg(r.error); else if (r.problems?.length) setMsg(`Nothing saved yet: ${r.problems.map((p) => p.error).join(" · ")}`); else { setMsg(`Saved ${r.saved} weights.`); setVals({}); }
        }}>{busy ? "Saving…" : `Save ${typed.length} weight${typed.length === 1 ? "" : "s"}`}</button>
        {msg && <span className="text-sm text-stone-700">{msg}</span>}
      </div>}
      {!typed.length && msg && <p className="mt-2 text-sm text-stone-700">{msg}</p>}
    </Card>
  );
}
