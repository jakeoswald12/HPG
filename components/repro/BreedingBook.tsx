"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Mic, Plus, Search, Trash2 } from "lucide-react";
import { useCached } from "@/lib/cache";
import { cachedHerd, onHerd, refreshHerd, type HerdRow } from "@/lib/animals";
import { landData, pastureLabel } from "@/lib/pasture";
import { addSire, deleteRow, reproData, saveRecords, turnBull, updateRow, type Repro } from "@/lib/breeding";
import {
  DEFAULT_GESTATION, HEAT_FROM, HEAT_TO, KIND_LABEL, STATE_LABEL, addDays, cowSeason, currentBreedingSeason, day, daysBetween, eventSeasonKey, heatWatch,
  parseSeasonKey, seasonKey, seasonRange, todayISO, weekOf, type BreedingEvent, type CowSeason, type Sire,
} from "@/lib/repro";
import PastureSelect from "@/components/pasture/PastureSelect";
import { AaaPanel, Card, PendingBanner, Pill, SeasonPicker, Stat, WeekBars } from "@/components/repro/ui";
import { BookBox, PAGE_SIZE, usePage } from "@/components/repro/BookBox";

/* The breeding book: who's been AI'd or bred and to which bull, preg checks, due dates, heat watch, bulls out, and
   the AAA breeding upload. One row per cow per calving season (that's how AAA's sheet works too). */

type Filter = "all" | CowSeason["state"] | "pending";

export default function BreedingBook({ head }: { head: ReactNode }) {
  const data = useCached("repro", () => reproData());
  const land = useCached("land", () => landData());
  const [herd, setHerd] = useState<HerdRow[] | null>(() => cachedHerd());
  useEffect(() => { const off = onHerd(setHerd); refreshHerd().then(setHerd); return off; }, []);
  const [season, setSeason] = useState(() => currentBreedingSeason());
  const [filter, setFilter] = useState<Filter>("all");
  const [week, setWeek] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [pf, setPf] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const [entry, setEntry] = useState<null | "one" | "preg">(null);

  const sires = useMemo(() => new Map((data?.sires ?? []).map((s) => [s.id, s])), [data]);
  const herdById = useMemo(() => new Map((herd ?? []).map((h) => [h.id, h])), [herd]);
  const seasons = useMemo(() => {
    const s = new Set<string>([currentBreedingSeason(), ...(data?.events ?? []).map((e) => eventSeasonKey(e, sires))]);
    const cur = parseSeasonKey(currentBreedingSeason());
    s.add(seasonKey(cur.season === "spring" ? "fall" : "spring", cur.season === "spring" ? cur.calvingYear : cur.calvingYear)); // the other season this year
    return [...s].sort((a, b) => seasonRange(b)[0].localeCompare(seasonRange(a)[0]));
  }, [data, sires]);

  // Cows on the book: current-herd females at least ~11 months old by the start of breeding, plus anyone with a record this season.
  const rows = useMemo(() => {
    if (!data || !herd) return [];
    const [from] = seasonRange(season);
    const breedStart = addDays(from, -DEFAULT_GESTATION - 30);
    const ids = new Set(herd.filter((h) => h.sex === "female" && h.status !== "reference" && h.current && h.birth_date && daysBetween(h.birth_date, breedStart) >= 330).map((h) => h.id));
    data.events.filter((e) => eventSeasonKey(e, sires) === season).forEach((e) => ids.add(e.cow_id));
    return [...ids].map((id) => ({ cow: herdById.get(id), s: cowSeason(id, season, data.events, data.calvings, sires) }));
  }, [data, herd, season, sires, herdById]);

  const counts = useMemo(() => rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.s.state]: (m[r.s.state] ?? 0) + 1, ...(r.s.pending ? { pending: (m.pending ?? 0) + 1 } : {}) }), {}), [rows]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) =>
      (filter === "all" || (filter === "pending" ? r.s.pending : r.s.state === filter)) &&
      (!week || (r.s.due && weekOf(r.s.due) === week)) &&
      (pf === "all" || (pf === "" ? !r.cow?.pasture_id : r.cow?.pasture_id === pf)) &&
      (!t || [r.cow?.tattoo, r.cow?.name].some((x) => (x ?? "").toLowerCase().includes(t))))
      .sort((a, b) => (a.s.due ?? "9999").localeCompare(b.s.due ?? "9999") || (a.cow?.tattoo ?? "").localeCompare(b.cow?.tattoo ?? "", undefined, { numeric: true }));
  }, [rows, filter, week, q, pf]);

  const resetKey = `${season}|${filter}|${week}|${q}|${pf}`;
  const [page, setPage] = usePage(resetKey);
  const heat = useMemo(() => (data ? heatWatch(data.events) : []), [data]);
  const [from, to] = seasonRange(season);
  const dueItems = rows.filter((r) => r.s.due && r.s.state !== "open").map((r) => ({ due: r.s.due!, done: r.s.state === "calved" }));
  const tag = (id: string) => herdById.get(id)?.tattoo ?? "?";
  const sireName = (id: string | null) => (id ? sires.get(id)?.name ?? "?" : "—");

  if (!data || !herd) return <div className="p-6 text-stone-500">Loading the breeding book…</div>;
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-4 px-4 py-6 md:px-5 md:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-wrap items-center gap-3">{head}</div>
        <SeasonPicker value={season} options={seasons} onChange={(v) => { setSeason(v); setWeek(null); }} />
        <button className={entry === "one" ? "btn" : "btn-ghost"} onClick={() => setEntry(entry === "one" ? null : "one")}><Plus className="h-4 w-4" />Add a record</button>
        <button className={entry === "preg" ? "btn" : "btn-ghost"} onClick={() => setEntry(entry === "preg" ? null : "preg")}>Preg check day</button>
      </div>
      <p className="-mt-2 text-sm text-stone-500">Calves due {day(from, true)} – {day(to, true)}. <Link href="/" className="inline-flex items-center gap-1 font-medium text-brand-700 underline"><Mic className="h-3.5 w-3.5" />Or just tell Voice</Link>: &ldquo;I AI&apos;d 3257 to Sitz Cowboy this morning.&rdquo;</p>

      <PendingBanner data={data} tables={["events"]} label={(b) => { const e = data.events.find((x) => x.batch_id === b); return e ? `Said ${day(new Date(e.created_at).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }))}` : "From Voice"; }} />
      {entry === "one" && <OneRecord data={data} herd={herd} onDone={() => setEntry(null)} />}
      {entry === "preg" && <PregDay herd={herd} onDone={() => setEntry(null)} />}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
        <Stat label="On the book" value={rows.length} on={filter === "all"} onClick={() => setFilter("all")} />
        <Stat label="No record yet" value={counts.none ?? 0} on={filter === "none"} onClick={() => setFilter("none")} />
        <Stat label="With a bull" value={counts.exposed ?? 0} on={filter === "exposed"} onClick={() => setFilter("exposed")} />
        <Stat label="Bred" value={counts.bred ?? 0} sub="AI'd or seen bred" on={filter === "bred"} onClick={() => setFilter("bred")} />
        <Stat label="Confirmed bred" value={counts.confirmed ?? 0} sub="preg checked" tone="good" on={filter === "confirmed"} onClick={() => setFilter("confirmed")} />
        <Stat label="Open" value={counts.open ?? 0} tone={counts.open ? "warn" : undefined} on={filter === "open"} onClick={() => setFilter("open")} />
        <Stat label="Calved" value={counts.calved ?? 0} on={filter === "calved"} onClick={() => setFilter("calved")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Due dates by week" right={<span className="text-xs text-stone-500">Tap a week to see those cows</span>}>
          <WeekBars items={dueItems} from={from} to={to} picked={week} onPick={setWeek} />
        </Card>
        <div className="space-y-4">
          <Card title={`Watch for heat (${heat.length})`} right={<span className="text-xs text-stone-500">{HEAT_FROM}–{HEAT_TO} days after AI</span>}>
            {heat.length === 0 ? <p className="text-sm text-stone-500">Nobody right now. Cows show up here 16–24 days after they&apos;re AI&apos;d, in case they come back in.</p> : (
              <ul className="divide-y divide-stone-100">
                {heat.map((h) => (
                  <li key={h.cow_id} className="flex items-center gap-3 py-2 text-[15px]">
                    <span className="w-16 font-bold">{tag(h.cow_id)}</span>
                    <span className="min-w-0 flex-1 truncate text-stone-600">AI&apos;d {day(h.ai.event_on)} to {sireName(h.ai.sire_id)}</span>
                    <Pill tone={h.day >= HEAT_FROM ? "amber" : "stone"}>Day {h.day}</Pill>
                  </li>
                ))}
              </ul>
            )}
            {heat.length > 0 && <p className="mt-2 text-xs text-stone-500">If one comes back in and the cleanup bull covers her, tell Voice (&ldquo;3257 came back in, bull bred her&rdquo;) and her due date moves.</p>}
          </Card>
          <BullsOut data={data} land={land} />
        </div>
      </div>

      <Card title={`Breeding book (${shown.length})`} right={
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" /><input className="input min-h-9 w-40 py-1 pl-8 text-sm" placeholder="Tag or name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <PastureSelect land={land} value={pf} onChange={setPf} allowAll="Any pasture" none="No pasture" className="min-h-9 w-auto py-1 text-sm" />
          {counts.pending ? <button className={`rounded-md px-2 py-1 text-xs font-semibold ${filter === "pending" ? "bg-amber-200" : "bg-amber-50 text-amber-900"}`} onClick={() => setFilter(filter === "pending" ? "all" : "pending")}>{counts.pending} waiting for OK</button> : null}
          {week && <Pill tone="dark">Week of {day(week)}</Pill>}
        </div>}>
        <BookBox resetKey={`${resetKey}|${page}`} page={page} total={shown.length} onPage={setPage} noun="cows">
          <table className="grid-t">
            <thead><tr><th className="w-6" /><th>Tag</th><th>Cow</th><th>Pasture</th><th>AI</th><th>Pasture bull</th><th>Preg check</th><th>Likely sire</th><th>Due</th><th>Status</th><th>AAA</th></tr></thead>
            <tbody>
              {shown.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(({ cow, s }) => {
                const ai = s.services.filter((e) => e.kind === "ai"), nat = s.services.filter((e) => e.kind === "natural"), chk = s.checks[s.checks.length - 1];
                const recs = [...s.services, ...s.checks];
                const sent = recs.length > 0 && recs.every((e) => e.aaa_sent_at), some = recs.some((e) => e.aaa_sent_at);
                const isOpen = open === s.cow_id;
                return (
                  <Fragment key={s.cow_id}>
                    <tr className={`cursor-pointer ${s.pending ? "outline-1 -outline-offset-1 outline-dashed outline-amber-400" : ""} ${isOpen ? "bg-stone-50" : ""}`} onClick={() => setOpen(isOpen ? null : s.cow_id)}>
                      <td>{isOpen ? <ChevronDown className="h-4 w-4 text-stone-400" /> : <ChevronRight className="h-4 w-4 text-stone-300" />}</td>
                      <td className="font-bold">{cow?.tattoo ?? "?"}</td>
                      <td className="max-w-48 truncate"><Link onClick={(e) => e.stopPropagation()} className="underline decoration-stone-300" href={`/animals/${s.cow_id}`}>{(cow?.name ?? "").replace(/^High ?Point /i, "") || "—"}</Link>{cow?.birth_date && <span className="ml-1 text-xs text-stone-400">{Math.floor(daysBetween(cow.birth_date, todayISO()) / 365.25)}y</span>}</td>
                      <td className="max-w-36 truncate text-xs text-stone-600">{pastureLabel(cow?.pasture_id, land)}</td>
                      <td className="whitespace-nowrap text-sm">{ai.length ? ai.map((e) => <div key={e.id}>{day(e.event_on)} · {short(sireName(e.sire_id))}</div>) : <span className="text-stone-300">—</span>}</td>
                      <td className="whitespace-nowrap text-sm">{nat.length ? nat.map((e) => <div key={e.id}>{short(sireName(e.sire_id))}{e.exposure_in && e.event_on === e.exposure_in ? <span className="text-xs text-stone-500"> in {day(e.event_on)}</span> : <span className="text-xs text-stone-500"> seen {day(e.event_on)}</span>}</div>) : <span className="text-stone-300">—</span>}</td>
                      <td className="whitespace-nowrap text-sm">{chk ? (chk.result === "open" ? <Pill tone="red">Open {day(chk.event_on)}</Pill> : <>{chk.days_preg}d <span className="text-xs text-stone-500">on {day(chk.event_on)}</span></>) : <span className="text-stone-300">—</span>}</td>
                      <td className="max-w-44 truncate text-sm" title={s.dueNote ?? ""}>{s.likelySire ? sireName(s.likelySire) : "—"}</td>
                      <td className="whitespace-nowrap font-semibold tabular-nums">{s.due ? day(s.due) : "—"}</td>
                      <td><Pill tone={s.state === "open" ? "red" : s.state === "confirmed" || s.state === "calved" ? "green" : s.state === "none" ? "stone" : "blue"}>{STATE_LABEL[s.state]}</Pill></td>
                      <td>{sent ? <Pill tone="green">Sent</Pill> : some ? <Pill tone="amber">Part sent</Pill> : recs.length ? <span className="text-xs text-stone-400">Not yet</span> : null}</td>
                    </tr>
                    {isOpen && <tr className="bg-stone-50"><td /><td colSpan={10}><CowDetail cowId={s.cow_id} s={s} sires={sires} land={land} herd={herdById} /></td></tr>}
                  </Fragment>
                );
              })}
              {!shown.length && <tr><td colSpan={11} className="py-6 text-center text-stone-500">{rows.length ? "No cows match." : "No cows on the book for this season yet."}</td></tr>}
            </tbody>
          </table>
        </BookBox>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <AaaPanel kind="breeding" season={season} data={data} />
        <SiresCard data={data} season={season} />
      </div>
    </div>
  );
}

const short = (n: string) => n.replace(/^(High ?Point|HighPoint|SITZ|Connealy|Boyd|Ellingson|Kraye|EZAR)\s+/i, "").slice(0, 22);

/* ---------- one cow, opened ---------- */
function CowDetail({ cowId, s, sires, land, herd }: { cowId: string; s: CowSeason; sires: Map<string, Sire>; land: ReturnType<typeof useCached<Awaited<ReturnType<typeof landData>>>>; herd: Map<string, HerdRow> }) {
  const [err, setErr] = useState<string | null>(null);
  const recs = [...s.services, ...s.checks].sort((a, b) => a.event_on.localeCompare(b.event_on));
  const cow = herd.get(cowId);
  return (
    <div className="space-y-3 py-2">
      {recs.length === 0 ? <p className="text-sm text-stone-500">No breeding records this season.</p> : (
        <table className="w-full text-sm">
          <tbody>{recs.map((e) => <EventRow key={e.id} e={e} sires={sires} land={land} onErr={setErr} />)}</tbody>
        </table>
      )}
      {s.dueNote && <p className="text-xs text-stone-500">Due date: {s.dueNote}{s.likelySire ? ` · ${sires.get(s.likelySire)?.gestation_days ?? DEFAULT_GESTATION}-day gestation for ${sires.get(s.likelySire)?.name}` : ""}.</p>}
      <QuickAdd cowTag={cow?.tattoo ?? ""} cowId={cowId} sires={sires} onErr={setErr} />
      {err && <p className="text-sm text-brand-700">{err}</p>}
    </div>
  );
}

function EventRow({ e, sires, land, onErr }: { e: BreedingEvent; sires: Map<string, Sire>; land: unknown; onErr: (s: string | null) => void }) {
  const g = Object.entries(e.guesses ?? {});
  const what = e.kind === "preg_check" ? (e.result === "open" ? "Preg check: open" : `Preg check: ${e.days_preg} days (bred about ${day(e.est_bred_on)})`)
    : e.kind === "ai" ? `AI to ${sires.get(e.sire_id ?? "")?.name ?? "?"}` : `${e.exposure_in && e.event_on === e.exposure_in ? "With" : "Bred by"} ${sires.get(e.sire_id ?? "")?.name ?? "?"}`;
  return (
    <tr className="border-b border-stone-200/70 align-top last:border-0">
      <td className="w-24 py-1.5 font-medium">{day(e.event_on, true)}</td>
      <td className="py-1.5"><Pill>{KIND_LABEL[e.kind]}</Pill> {what}{e.pasture_id && <span className="text-stone-500"> · {pastureLabel(e.pasture_id, land as never)}</span>}
        {e.due_on && e.kind !== "preg_check" && <span className="text-stone-500"> · due {day(e.due_on)}</span>}
        {e.status === "pending" && <> <Pill tone="amber">Waiting for OK</Pill></>}
        {e.aaa_sent_at && <> <Pill tone="green">Sent to AAA</Pill></>}
        {g.length > 0 && <div className="text-xs text-amber-800">{g.map(([k, v]) => `${k}: ${v}`).join(" · ")}</div>}
        {e.said && <div className="text-xs italic text-stone-500">&ldquo;{e.said}&rdquo;</div>}
        {e.notes && <div className="text-xs text-stone-600">{e.notes}</div>}
      </td>
      <td className="w-10 py-1.5 text-right">
        {!e.aaa_sent_at && <button title="Delete this record" className="rounded p-1 text-stone-400 hover:bg-white hover:text-brand-700"
          onClick={async () => { if (!confirm("Delete this record?")) return; try { await deleteRow("breeding_events", e.id); } catch (x) { onErr(String(x)); } }}><Trash2 className="h-4 w-4" /></button>}
      </td>
    </tr>
  );
}

/* Add one record to an opened cow. */
function QuickAdd({ cowTag, cowId, sires, onErr }: { cowTag: string; cowId: string; sires: Map<string, Sire>; onErr: (s: string | null) => void }) {
  const [type, setType] = useState<"ai" | "natural" | "preg_check">("ai");
  const [date, setDate] = useState(todayISO());
  const [sire, setSire] = useState("");
  const [days, setDays] = useState("");
  const [busy, setBusy] = useState(false);
  const list = [...sires.values()].filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <form className="flex flex-wrap items-end gap-2 rounded-lg border border-stone-200 bg-white p-2" onSubmit={async (ev) => {
      ev.preventDefault(); setBusy(true); onErr(null);
      const r = await saveRecords([{ type, cow: cowTag, cow_id: cowId, date, ...(type === "preg_check" ? (days.toLowerCase().startsWith("o") ? { open: true } : { days_preg: Number(days) }) : sire ? { sire_id: sire } : {}) }]);
      setBusy(false);
      if (r.error || r.problems?.length) onErr(r.error ?? r.problems!.map((p) => p.error).join(" ")); else { setDays(""); }
    }}>
      <label className="text-xs text-stone-500">Add<select className="input mt-0.5 min-h-9 py-1 text-sm" value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="ai">AI</option><option value="natural">Seen bred (pasture)</option><option value="preg_check">Preg check</option></select></label>
      <label className="text-xs text-stone-500">Date<input type="date" className="input mt-0.5 min-h-9 py-1 text-sm" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
      {type !== "preg_check" ? (
        <label className="text-xs text-stone-500">Bull<select className="input mt-0.5 min-h-9 w-56 py-1 text-sm" value={sire} onChange={(e) => setSire(e.target.value)} required={type === "ai"}>
          <option value="">{type === "natural" ? "The bull in her pasture" : "Pick the AI sire"}</option>
          {list.filter((s) => type === "natural" || s.kind === "ai" || true).map((s) => <option key={s.id} value={s.id}>{s.name}{s.kind === "herd" ? " (herd bull)" : ""}</option>)}
        </select></label>
      ) : (
        <label className="text-xs text-stone-500">Days pregnant, or &ldquo;open&rdquo;<input className="input mt-0.5 min-h-9 w-36 py-1 text-sm" value={days} onChange={(e) => setDays(e.target.value)} required placeholder="60 or open" /></label>
      )}
      <button className="btn min-h-9 text-sm" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}

/* ---------- add records from the top of the page ---------- */
function OneRecord({ data, herd, onDone }: { data: Repro; herd: HerdRow[]; onDone: () => void }) {
  const [type, setType] = useState<"ai" | "natural" | "preg_check">("ai");
  const [cow, setCow] = useState("");
  const [date, setDate] = useState(todayISO());
  const [sire, setSire] = useState("");
  const [days, setDays] = useState("");
  const [sync, setSync] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tags = useMemo(() => herd.filter((h) => h.sex === "female" && h.current && h.tattoo).map((h) => h.tattoo!), [herd]);
  return (
    <Card title="Add a breeding record">
      <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setMsg(null);
        const r = await saveRecords([{ type, cow, date, ...(type === "preg_check" ? (days.toLowerCase().startsWith("o") ? { open: true } : { days_preg: Number(days) }) : { ...(sire ? { sire_id: sire } : {}), ...(type === "ai" ? { synchronized: sync } : {}) }) }]);
        setBusy(false);
        if (r.error || r.problems?.length) setMsg(r.error ?? r.problems!.map((p) => p.error).join(" "));
        else { setMsg(`Saved ${cow}.`); setCow(""); setDays(""); }
      }}>
        <label className="text-sm text-stone-600">What<select className="input mt-1" value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="ai">AI service</option><option value="natural">Seen bred / with a bull</option><option value="preg_check">Preg check</option></select></label>
        <label className="text-sm text-stone-600">Cow tag<input className="input mt-1 w-28" list="cow-tags" value={cow} onChange={(e) => setCow(e.target.value)} required autoFocus /></label>
        <datalist id="cow-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
        <label className="text-sm text-stone-600">Date<input type="date" className="input mt-1" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
        {type !== "preg_check" ? <>
          <label className="text-sm text-stone-600">Bull<select className="input mt-1 w-64" value={sire} onChange={(e) => setSire(e.target.value)} required={type === "ai"}>
            <option value="">{type === "natural" ? "The bull in her pasture" : "Pick the AI sire"}</option>
            {[...data.sires].filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name)).map((s) => <option key={s.id} value={s.id}>{s.name}{s.kind === "herd" ? " (herd bull)" : ""}</option>)}
          </select></label>
          {type === "ai" && <label className="flex min-h-11 items-center gap-2 text-sm text-stone-600"><input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} /> Synchronized</label>}
        </> : <label className="text-sm text-stone-600">Days pregnant, or &ldquo;open&rdquo;<input className="input mt-1 w-36" value={days} onChange={(e) => setDays(e.target.value)} required placeholder="60 or open" /></label>}
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Close</button>
      </form>
      {msg && <p className="mt-2 text-sm text-stone-700">{msg}</p>}
      <p className="mt-2 text-xs text-stone-500">Leave the bull blank for a pasture breeding and the app uses the bull listed in her pasture on that date. A new AI sire can be added under Bulls &amp; sires below.</p>
    </Card>
  );
}

/* Preg check day: type tag and days (or "o" for open), Enter, next cow. Save them all at the end. */
function PregDay({ herd, onDone }: { herd: HerdRow[]; onDone: () => void }) {
  const [date, setDate] = useState(todayISO());
  const [line, setLine] = useState("");
  const [list, setList] = useState<{ cow: string; days?: number; open?: boolean }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const known = useMemo(() => new Set(herd.filter((h) => h.sex === "female").map((h) => (h.tattoo ?? "").toLowerCase())), [herd]);
  function add() {
    const m = line.trim().match(/^#?(\S+)\s+(\d{1,3}|o(?:pen)?)$/i);
    if (!m) { setMsg('Type the tag, a space, then days pregnant or "o" for open. Example: 4145 60'); return; }
    setList((l) => [...l.filter((x) => x.cow !== m[1]), /^o/i.test(m[2]) ? { cow: m[1], open: true } : { cow: m[1], days: Number(m[2]) }]);
    setLine(""); setMsg(null);
  }
  return (
    <Card title="Preg check day" right={<label className="text-sm text-stone-600">Checked on <input type="date" className="input ml-1 inline-block w-auto min-h-9 py-1" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>}>
      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2">
        <input className="input max-w-xs text-lg" placeholder="4145 60   or   3301 o" value={line} onChange={(e) => setLine(e.target.value)} autoFocus />
        <button className="btn-ghost">Add</button>
      </form>
      {msg && <p className="mt-2 text-sm text-brand-700">{msg}</p>}
      {list.length > 0 && <>
        <div className="mt-3 flex flex-wrap gap-2">{list.map((x) => (
          <span key={x.cow} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-semibold ${x.open ? "bg-brand-50 text-brand-800" : known.has(x.cow.toLowerCase()) ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`} title={known.has(x.cow.toLowerCase()) ? "" : "No cow with this tag in the herd list"}>
            {x.cow} · {x.open ? "open" : `${x.days}d`}<button type="button" className="ml-1 text-stone-400 hover:text-stone-700" onClick={() => setList((l) => l.filter((y) => y.cow !== x.cow))}>×</button>
          </span>))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button className="btn" disabled={busy} onClick={async () => {
            setBusy(true); setMsg(null);
            const r = await saveRecords(list.map((x) => ({ type: "preg_check" as const, cow: x.cow, date, ...(x.open ? { open: true } : { days_preg: x.days }) })));
            setBusy(false);
            if (r.error) setMsg(r.error);
            else if (r.problems?.length) setMsg(`Nothing saved yet. Fix these first: ${r.problems.map((p) => `${p.input.cow}: ${p.error}`).join(" · ")}`);
            else { setMsg(`Saved ${r.saved} preg checks.`); setList([]); }
          }}>{busy ? "Saving…" : `Save ${list.length} preg check${list.length === 1 ? "" : "s"}`}</button>
          <span className="text-sm text-stone-500">{list.filter((x) => x.open).length} open · {list.filter((x) => !x.open).length} bred</span>
          <button type="button" className="btn-ghost ml-auto" onClick={onDone}>Close</button>
        </div>
      </>}
      <p className="mt-2 text-xs text-stone-500">Each bred cow gets an estimated breeding date (check date minus days). If that lands within a week of her AI date she&apos;s counted to the AI sire; otherwise to the pasture bull.</p>
    </Card>
  );
}

/* ---------- bulls in pastures ---------- */
function BullsOut({ data, land }: { data: Repro; land: Awaited<ReturnType<typeof landData>> | undefined }) {
  const [pasture, setPasture] = useState("");
  const [sire, setSire] = useState("");
  const [date, setDate] = useState(todayISO());
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const sires = new Map(data.sires.map((s) => [s.id, s]));
  const out = data.bulls.filter((b) => !b.turned_out).sort((a, b) => pastureLabel(a.pasture_id, land).localeCompare(pastureLabel(b.pasture_id, land)));
  const pulled = data.bulls.filter((b) => b.turned_out && daysBetween(b.turned_out, todayISO()) < 120);
  return (
    <Card title={`Bulls out (${out.length})`} right={<button className="text-sm font-medium underline" onClick={() => setAdding(!adding)}>{adding ? "Close" : "Turn a bull in"}</button>}>
      {adding && (
        <form className="mb-3 flex flex-wrap items-end gap-2 rounded-lg bg-stone-50 p-2" onSubmit={async (e) => { e.preventDefault(); setErr(null); try { await turnBull(pasture, sire, date); setAdding(false); setSire(""); } catch (x) { setErr(String(x)); } }}>
          <label className="text-xs text-stone-500">Pasture<PastureSelect land={land} value={pasture} onChange={setPasture} className="mt-0.5 min-h-9 py-1 text-sm" none="Pick a pasture" /></label>
          <label className="text-xs text-stone-500">Bull<select className="input mt-0.5 min-h-9 w-52 py-1 text-sm" value={sire} onChange={(e) => setSire(e.target.value)} required>
            <option value="">Pick a bull</option>{[...data.sires].sort((a, b) => Number(b.kind === "herd") - Number(a.kind === "herd") || a.name.localeCompare(b.name)).map((s) => <option key={s.id} value={s.id}>{s.name}{s.kind === "herd" ? " (herd bull)" : ""}</option>)}
          </select></label>
          <label className="text-xs text-stone-500">Turned in<input type="date" className="input mt-0.5 min-h-9 py-1 text-sm" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
          <button className="btn min-h-9 text-sm" disabled={!pasture || !sire}>Save</button>
        </form>
      )}
      {out.length === 0 ? <p className="text-sm text-stone-500">No bulls listed with cows. Turn one in here or tell Voice (&ldquo;I put Roughage Buster in the East 80 today&rdquo;) so pasture breedings get the right sire.</p> : (
        <ul className="divide-y divide-stone-100">{out.map((b) => (
          <li key={b.id} className="flex items-center gap-2 py-2 text-[15px]">
            <span className="min-w-0 flex-1"><b>{sires.get(b.sire_id)?.name}</b><span className="block text-xs text-stone-500">{pastureLabel(b.pasture_id, land)} · in since {day(b.turned_in)} ({daysBetween(b.turned_in, todayISO())} days)</span></span>
            <button className="btn-ghost min-h-8 px-2.5 text-sm" onClick={async () => { const d = prompt("Date he was pulled (YYYY-MM-DD)", todayISO()); if (!d) return; try { await updateRow("pasture_bulls", b.id, { turned_out: d }); } catch (x) { setErr(String(x)); } }}>Pull</button>
          </li>))}
        </ul>
      )}
      {pulled.length > 0 && <p className="mt-2 text-xs text-stone-500">Pulled lately: {pulled.map((b) => `${sires.get(b.sire_id)?.name} (${pastureLabel(b.pasture_id, land)}, ${day(b.turned_in)}–${day(b.turned_out)})`).join("; ")}</p>}
      {err && <p className="text-sm text-brand-700">{err}</p>}
    </Card>
  );
}

/* ---------- bulls and AI sires: registration numbers (AAA needs them) and gestation length ---------- */
function SiresCard({ data, season }: { data: Repro; season: string }) {
  const [show, setShow] = useState(false);
  const [name, setName] = useState(""); const [reg, setReg] = useState(""); const [kind, setKind] = useState<"ai" | "herd">("ai");
  const [err, setErr] = useState<string | null>(null);
  const sires = new Map(data.sires.map((s) => [s.id, s]));
  const used = new Map<string, number>();
  data.events.filter((e) => e.kind !== "preg_check" && eventSeasonKey(e, sires) === season).forEach((e) => e.sire_id && used.set(e.sire_id, (used.get(e.sire_id) ?? 0) + 1));
  const missing = data.sires.filter((s) => used.has(s.id) && !s.reg_no);
  const list = [...data.sires].sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0) || Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  return (
    <Card title="Bulls & sires" right={<button className="text-sm font-medium underline" onClick={() => setShow(!show)}>{show ? "Hide" : `Show all ${data.sires.length}`}</button>}>
      {missing.length > 0 && <p className="mb-2 text-sm text-brand-700">{missing.length} bull{missing.length === 1 ? "" : "s"} used this season {missing.length === 1 ? "has" : "have"} no registration number yet (AAA needs it): {missing.map((s) => s.name).join(", ")}.</p>}
      <p className="text-sm text-stone-500">Due dates use each bull&apos;s gestation length (default {DEFAULT_GESTATION} days). Settle rates are on each bull&apos;s own page.</p>
      {show && <>
        <div className="mt-3 max-h-[28rem] overflow-auto">
          <table className="grid-t">
            <thead className="sticky top-0 bg-white"><tr><th>Bull</th><th>Type</th><th>Reg #</th><th className="text-right">Gestation</th><th className="text-right">Used this season</th><th>In use</th></tr></thead>
            <tbody>{list.map((s) => (
              <tr key={s.id}>
                <td className="max-w-64 truncate">{s.animal_id ? <Link className="underline" href={`/animals/${s.animal_id}`}>{s.name}</Link> : s.name}</td>
                <td><select className="rounded border-stone-200 bg-transparent text-sm" value={s.kind} onChange={(e) => updateRow("breeding_sires", s.id, { kind: e.target.value }).catch((x) => setErr(String(x)))}><option value="ai">AI sire</option><option value="herd">Herd bull</option></select></td>
                <td><input className="w-28 rounded border border-stone-200 px-1.5 py-0.5 font-mono text-xs" defaultValue={s.reg_no ?? ""} placeholder="needed" onBlur={(e) => e.target.value.trim() !== (s.reg_no ?? "") && updateRow("breeding_sires", s.id, { reg_no: e.target.value.trim() || null }).catch((x) => setErr(String(x)))} /></td>
                <td className="text-right"><input type="number" min={260} max={300} className="w-16 rounded border border-stone-200 px-1.5 py-0.5 text-right text-sm" defaultValue={s.gestation_days} onBlur={(e) => Number(e.target.value) !== s.gestation_days && updateRow("breeding_sires", s.id, { gestation_days: Number(e.target.value) }).catch((x) => setErr(String(x)))} /></td>
                <td className="text-right tabular-nums">{used.get(s.id) ?? ""}</td>
                <td><input type="checkbox" checked={s.active} onChange={(e) => updateRow("breeding_sires", s.id, { active: e.target.checked }).catch((x) => setErr(String(x)))} /></td>
              </tr>))}
            </tbody>
          </table>
        </div>
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); setErr(null); try { await addSire({ name, reg_no: reg, kind }); setName(""); setReg(""); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); } }}>
          <label className="text-xs text-stone-500">New bull<input className="input mt-0.5 min-h-9 w-56 py-1 text-sm" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Name" /></label>
          <label className="text-xs text-stone-500">Reg #<input className="input mt-0.5 min-h-9 w-32 py-1 text-sm" value={reg} onChange={(e) => setReg(e.target.value)} /></label>
          <label className="text-xs text-stone-500">Type<select className="input mt-0.5 min-h-9 py-1 text-sm" value={kind} onChange={(e) => setKind(e.target.value as "ai" | "herd")}><option value="ai">AI sire</option><option value="herd">Herd bull</option></select></label>
          <button className="btn min-h-9 text-sm">Add</button>
        </form>
      </>}
      {err && <p className="mt-2 text-sm text-brand-700">{err}</p>}
    </Card>
  );
}
