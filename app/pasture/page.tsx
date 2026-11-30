"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, DoorOpen, MapPin, Pencil, Plus, Scissors, Trash2, X } from "lucide-react";
import { useCached } from "@/lib/cache";
import { cachedHerd, onHerd, refreshHerd, type HerdRow } from "@/lib/animals";
import {
  USES, addGate, cutOutParcel, deleteGate, acresOf, addPasture, addTract, ageText, clipTo, deletePasture, deleteTract, landData, parcelAt, reloadLand, round1, unionAll,
  TENURES, isCurrent, tenureLabel, updatePasture, updateTract, usageLabel, type CountyParcel, type LandData, type Pasture, type PastureUse, type Shape, type Tenure, type Tract,
} from "@/lib/pasture";
import MoveForm from "@/components/pasture/MoveForm";
import { shortDate } from "@/lib/format";
import type { EditApi, Mode, Sel } from "@/components/pasture/PastureMap";

const PastureMap = dynamic(() => import("@/components/pasture/PastureMap"), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-stone-200" /> });

type Panel =
  | { k: "list" }
  | { k: "tract"; id: string }
  | { k: "pasture"; id: string }
  | { k: "add"; how: "pick" | "draw" | "type" | null; shape?: Shape | null }
  | { k: "newPasture"; tractId: string; shape: Shape | null }
  | { k: "cutout"; parentId: string; shape: Shape | null }
  | { k: "gates"; parentId: string }
  | { k: "editShape"; target: NonNullable<Sel> };

export default function PasturePage() {
  const land = useCached<LandData>("land", () => landData());
  const [panel, setPanel] = useState<Panel>({ k: "list" });
  const [focus, setFocus] = useState<Sel | "all">("all");
  const [picked, setPicked] = useState<CountyParcel[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const editApi = useRef<EditApi | null>(null);
  const [herd, setHerd] = useState<HerdRow[] | null>(() => cachedHerd());
  useEffect(() => { const off = onHerd(setHerd); refreshHerd().then(setHerd); return off; }, []);
  useEffect(() => { if (!err) return; const t = setTimeout(() => setErr(null), 7000); return () => clearTimeout(t); }, [err]);
  const gatesDone = (parentId: string) => {
    const parent = land?.pastures.find((x) => x.id === parentId);
    const lone = parent && land!.pastures.filter((x) => x.tract_id === parent.tract_id).length === 1;
    go(lone ? { k: "tract", id: parent!.tract_id } : { k: "pasture", id: parentId });
  };
  // Escape (or Cancel) drops whatever is being drawn or edited and goes back.
  const cancelDraw = () => {
    if (panel.k === "newPasture") go({ k: "tract", id: panel.tractId });
    else if (panel.k === "add") { setPicked([]); go({ k: "list" }); }
    else if (panel.k === "gates") gatesDone(panel.parentId);
    else if (panel.k === "cutout") {
      const parent = land?.pastures.find((x) => x.id === panel.parentId);
      const lone = parent && land!.pastures.filter((x) => x.tract_id === parent.tract_id).length === 1;
      go(lone ? { k: "tract", id: parent.tract_id } : { k: "pasture", id: panel.parentId });
    }
    else if (panel.k === "editShape") go(panel.target.kind === "tract" ? { k: "tract", id: panel.target.id } : { k: "pasture", id: panel.target.id });
  };
  const cancelRef = useRef(cancelDraw);
  cancelRef.current = cancelDraw;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cancelRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const reload = async () => { await reloadLand(); };
  const safe = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } };
  const go = (p: Panel, f?: Sel | "all") => { setPanel(p); if (f !== undefined) setFocus(f); };

  const sel: Sel = panel.k === "tract" ? { kind: "tract", id: panel.id } : panel.k === "pasture" ? { kind: "pasture", id: panel.id } : panel.k === "newPasture" ? { kind: "tract", id: panel.tractId } : panel.k === "cutout" || panel.k === "gates" ? { kind: "pasture", id: panel.parentId } : null;
  const mode: Mode = (panel.k === "add" && panel.how === "pick") || panel.k === "gates" ? "pick" : (panel.k === "add" && panel.how === "draw" && !panel.shape) || (panel.k === "newPasture" && !panel.shape) || (panel.k === "cutout" && !panel.shape) ? "draw" : panel.k === "editShape" ? "edit" : "view";

  const onPick = async (lat: number, lng: number) => {
    if (panel.k === "gates") {
      const parent = land?.pastures.find((x) => x.id === panel.parentId);
      if (parent) await safe(async () => { await addGate(parent, lat, lng); await reload(); });
      return;
    }
    try {
      const p = await parcelAt(lat, lng);
      if (!p) { setErr("No county parcel there."); return; }
      setPicked((cur) => cur.some((x) => x.key === p.key) ? cur.filter((x) => x.key !== p.key) : [...cur, p]);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const onDrawn = (g: Shape) => {
    if (panel.k === "add") setPanel({ ...panel, shape: g });
    if (panel.k === "newPasture") {
      const t = land?.tracts.find((x) => x.id === panel.tractId);
      const clipped = clipTo(g, t?.shape ?? null);
      if (!clipped) { setErr("That shape is outside this farm. Draw it inside the yellow line."); return; }
      setPanel({ ...panel, shape: clipped });
    }
    if (panel.k === "cutout") {
      const parent = land?.pastures.find((x) => x.id === panel.parentId);
      const clipped = clipTo(g, parent?.shape ?? null);
      if (!clipped) { setErr("Draw the area inside the parcel you're cutting from."); return; }
      setPanel({ ...panel, shape: clipped });
    }
  };

  return (
    <div className="flex flex-col md:h-dvh md:flex-row">
      <div className="relative isolate h-[46vh] shrink-0 md:h-full md:min-w-0 md:flex-1">
        {land ? <PastureMap land={land} sel={sel} onSelect={(s, direct) => {
            if (!s) return;
            const p = s.kind === "pasture" ? land.pastures.find((x) => x.id === s.id) : null;
            const lone = p ? land.pastures.filter((x) => x.tract_id === p.tract_id).length === 1 : false;
            // Clicking a name opens exactly that farm or parcel.
            if (direct) { go(!p || lone ? { k: "tract", id: p?.tract_id ?? s.id } : { k: "pasture", id: p.id }, s); return; }
            // Clicking inside a farm opens the farm first; once that farm is open, a click opens the parcel under it.
            const openFarm = panel.k === "tract" ? panel.id : panel.k === "pasture" ? land.pastures.find((x) => x.id === panel.id)?.tract_id : null;
            if (p && !lone && openFarm === p.tract_id) go({ k: "pasture", id: p.id });
            else go({ k: "tract", id: p?.tract_id ?? s.id }, { kind: "tract", id: p?.tract_id ?? s.id });
          }}
          mode={mode} picked={picked} onGateClick={panel.k === "gates" ? (id) => safe(async () => { await deleteGate(id); await reload(); }) : undefined} draft={panel.k === "add" || panel.k === "newPasture" || panel.k === "cutout" ? panel.shape ?? null : null} onPick={onPick} onDrawn={onDrawn} focus={focus}
          edit={panel.k === "editShape" ? panel.target : null} editApi={(a) => { editApi.current = a; }} />
          : <div className="h-full w-full animate-pulse bg-stone-200" />}
        {mode !== "view" && <div className="absolute inset-x-2 top-2 z-[600] mx-auto max-w-md rounded-xl bg-stone-900/90 px-3 py-2 text-center text-sm text-white shadow-lg md:right-14">
          {mode === "pick" ? (panel.k === "gates" ? "Tap the fence where each gate is. Tap a gate to remove it. Esc when done." : "Tap each parcel to add it. Tap again to take it off.")
            : mode === "draw" ? "Tap around the edge to draw it. Tap the first point (or double-click) to finish. Esc cancels."
            : "Drag the corners to fix the shape, then press Save shape."}
        </div>}
      </div>
      <aside className="w-full shrink-0 overflow-y-auto border-l border-stone-200 bg-stone-50 md:h-full md:w-[440px]">
        <div className="space-y-4 p-4 md:p-5">
          {err && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">{err}</div>}
          {!land ? <p className="text-stone-500">Loading…</p>
            : panel.k === "list" ? <Overview land={land} herd={herd} go={go} />
            : panel.k === "tract" ? <TractPanel key={panel.id} land={land} id={panel.id} herd={herd} go={go} reload={reload} safe={safe} />
            : panel.k === "pasture" ? <PasturePanel key={panel.id} land={land} id={panel.id} herd={herd} go={go} reload={reload} safe={safe} />
            : panel.k === "add" ? <AddGround land={land} panel={panel} setPanel={setPanel} picked={picked} setPicked={setPicked} go={go} reload={reload} safe={safe} />
            : panel.k === "gates" ? <GatesPanel land={land} parentId={panel.parentId} done={() => gatesDone(panel.parentId)} reload={reload} safe={safe} />
            : panel.k === "cutout" ? <CutOut land={land} panel={panel} setPanel={setPanel} go={go} reload={reload} safe={safe} />
            : panel.k === "newPasture" ? <NewPasture land={land} panel={panel} setPanel={setPanel} go={go} reload={reload} safe={safe} />
            : <EditShape land={land} target={panel.target} go={go} reload={reload} safe={safe} editApi={editApi} />}
        </div>
      </aside>
    </div>
  );
}

type Nav = (p: Panel, f?: Sel | "all") => void;
type Safe = (f: () => Promise<unknown>) => Promise<void>;

/* ---------- Everything at a glance ---------- */

function Overview({ land, herd, go }: { land: LandData; herd: HerdRow[] | null; go: Nav }) {
  const owned = land.tracts.filter((t) => t.tenure === "owned").reduce((s, t) => s + (t.acres ?? 0), 0);
  const rented = land.tracts.filter((t) => t.tenure === "rented").reduce((s, t) => s + (t.acres ?? 0), 0);
  const now = new Set(land.tracts.filter(isCurrent).map((t) => t.id));
  const graze = land.pastures.filter((p) => p.use === "pasture" && now.has(p.tract_id)).reduce((s, p) => s + (p.acres ?? 0), 0);
  const former = land.tracts.filter((t) => !isCurrent(t));
  const head = [...land.stats.values()].reduce((s, x) => s + x.head, 0);
  const calves = [...land.stats.values()].reduce((s, x) => s + x.calves, 0);
  const unplaced = (herd ?? []).filter((a) => a.current && !a.pasture_id).length;
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1 className="h1">Farms</h1>
        <button className="btn min-h-10 px-3 text-sm" onClick={() => go({ k: "add", how: null })}><Plus className="h-4 w-4" />Add farm</button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Owned" value={`${Math.round(owned)} ac`} />
        <Stat label="Rented" value={`${Math.round(rented)} ac`} />
        <Stat label="Pasture" value={`${Math.round(graze)} ac`} />
        <Stat label="Head out" value={head || "—"} />
        <Stat label="Calves" value={calves || "—"} />
        <Stat label="Head / acre" value={graze && head ? (head / graze).toFixed(2) : "—"} />
      </div>
      {unplaced > 0 && <p className="text-sm text-stone-500">{unplaced} animals in the current herd aren&apos;t on a pasture yet. <Link className="underline" href="/herd">Pick them on the Herd tab</Link> and use Move to pasture.</p>}
      <div className="space-y-2">
        {land.tracts.filter(isCurrent).map((t) => <FarmCard key={t.id} t={t} land={land} go={go} />)}
        {!land.tracts.length && <p className="text-stone-500">No farms yet. Press Add farm.</p>}
      </div>
      {former.length > 0 && <div className="space-y-2">
        <h2 className="pt-2 text-xs font-semibold uppercase tracking-wider text-stone-500">Former farms</h2>
        {former.map((t) => <FarmCard key={t.id} t={t} land={land} go={go} />)}
      </div>}
      <p className="text-xs text-stone-400">Owned farms are what Clarke County lists under Brian &amp; Melinda Oswald&apos;s trust (checked Nov 2026). Clarke and the six counties around it were searched. Farms sold or no longer rented stay under Former farms with their grazing history.</p>
    </>
  );
}

/** A farm: one short row (name, owned/rented, acres, head). Once it's split into parcels, each parcel is listed under it. */
function FarmCard({ t, land, go }: { t: Tract; land: LandData; go: Nav }) {
  const fields = land.pastures.filter((p) => p.tract_id === t.id);
  const head = fields.reduce((n, p) => n + (land.stats.get(p.id)?.head ?? 0), 0);
  const now = isCurrent(t);
  return (
    <div className={`overflow-hidden rounded-xl border ${now ? "border-stone-200 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)]" : "border-dashed border-stone-300 text-stone-500"}`}>
      <button onClick={() => go({ k: "tract", id: t.id }, { kind: "tract", id: t.id })} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-stone-50">
        <span className={`min-w-0 flex-1 truncate font-semibold ${now ? "text-stone-900" : ""}`}>{t.name}</span>
        <Tag tenure={t.tenure} />
        <span className="w-16 shrink-0 text-right text-sm tabular-nums text-stone-600">{t.acres != null ? `${Math.round(t.acres)} ac` : "—"}</span>
        {now && <span className="w-12 shrink-0 text-right text-sm tabular-nums"><b>{head}</b> <span className="text-stone-500">hd</span></span>}
      </button>
      {fields.length > 1 && <div className="divide-y divide-stone-100 border-t border-stone-100 px-2 py-1">
        {fields.map((p) => <PastureRow key={p.id} p={p} land={land} onClick={() => go({ k: "pasture", id: p.id }, { kind: "pasture", id: p.id })} />)}
      </div>}
    </div>
  );
}

function PastureRow({ p, land, onClick }: { p: Pasture; land: LandData; onClick: () => void }) {
  const s = land.stats.get(p.id);
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-stone-50">
      <span className="min-w-0 flex-1 truncate text-stone-800">{p.name}</span>
      <span className="shrink-0 text-xs text-stone-500">{usageLabel(p.use)}</span>
      <span className="w-16 shrink-0 text-right tabular-nums text-stone-600">{p.acres != null ? `${Math.round(p.acres)} ac` : "—"}</span>
      <span className="w-12 shrink-0 text-right tabular-nums">{p.use === "pasture" ? <><b>{s?.head ?? 0}</b> <span className="text-stone-500">hd</span></> : ""}</span>
    </button>
  );
}

/* ---------- One farm ---------- */

function TractPanel({ land, id, herd, go, reload, safe }: { land: LandData; id: string; herd: HerdRow[] | null; go: Nav; reload: () => Promise<unknown>; safe: Safe }) {
  const t = land.tracts.find((x) => x.id === id);
  const [name, setName] = useState(t?.name ?? "");
  const [notes, setNotes] = useState(t?.notes ?? "");
  const [acres, setAcres] = useState(t?.acres != null ? String(t.acres) : "");
  if (!t) return <Back go={go} />;
  const ps = land.pastures.filter((p) => p.tract_id === t.id);
  const single = ps.length === 1 ? ps[0] : null;
  const save = (patch: Partial<Tract>) => safe(async () => {
    await updateTract(t.id, patch);
    // A farm that isn't split into parcels yet: its one parcel goes by the farm's name.
    if (patch.name && single) await updatePasture(single, { name: patch.name });
    await reload();
  });
  return (
    <>
      <Back go={go} />
      <input className="inline-field text-2xl font-bold text-stone-900" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== t.name && save({ name: name.trim() })} aria-label="Name" />
      <select className="input" aria-label="Ownership" value={t.tenure} onChange={(e) => save({ tenure: e.target.value as Tenure })}>
        {TENURES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
      </select>
      {single ? <>
        <PasturePanel land={land} id={single.id} herd={herd} go={go} reload={reload} safe={safe} embedded />
        {t.shape && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "newPasture", tractId: t.id, shape: null }, { kind: "tract", id: t.id })}><Pencil className="h-4 w-4" />Split into parcels</button>}
        {single.shape && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "gates", parentId: single.id }, { kind: "tract", id: t.id })}><DoorOpen className="h-4 w-4" />Add or remove gates</button>}
        {single.shape && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "cutout", parentId: single.id, shape: null }, { kind: "tract", id: t.id })}><Scissors className="h-4 w-4" />Cut out an area</button>}
      </> : <>
        {!t.shape && <label className="block"><span className="label">Total acres</span>
          <input className="input" inputMode="decimal" value={acres} onChange={(e) => setAcres(e.target.value)} onBlur={() => { const n = Number(acres); if (Number.isFinite(n) && n !== t.acres) save({ acres: n || null }); }} /></label>}
        <FarmStats t={t} fields={ps} land={land} />
        <div className="card space-y-1 p-3">
          <div className="flex items-center justify-between px-1"><h2 className="h2">Parcels</h2>
            <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "newPasture", tractId: t.id, shape: null }, { kind: "tract", id: t.id })}><Pencil className="h-4 w-4" />Draw a parcel</button></div>
          {ps.map((p) => <PastureRow key={p.id} p={p} land={land} onClick={() => go({ k: "pasture", id: p.id }, { kind: "pasture", id: p.id })} />)}
          <p className="px-1 pt-1 text-xs text-stone-500">Draw each parcel inside the yellow line and mark it Pasture, Timber/Ponds, Row crop, Lots or Misc. Any parcel other than Pasture drawn inside a pasture takes its acres out of that pasture.</p>
        </div>
      </>}
      <label className="block"><span className="label">Notes</span>
        <textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (t.notes ?? "") && save({ notes })} /></label>
      <div className="flex flex-wrap gap-2">
        {t.shape && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "editShape", target: { kind: "tract", id: t.id } })}><MapPin className="h-4 w-4" />Fix outline</button>}
        <button className="btn-danger" onClick={() => { if (confirm(`Delete ${t.name}${ps.length > 1 ? ` and its ${ps.length} parcels` : ""}? Animals on it will show no pasture.`)) safe(async () => { await deleteTract(t.id); await reload(); go({ k: "list" }, "all"); }); }}><Trash2 className="h-4 w-4" />Delete farm</button>
      </div>
    </>
  );
}

/** Totals for a farm that's split into parcels. */
function FarmStats({ t, fields, land }: { t: Tract; fields: Pasture[]; land: LandData }) {
  const st = fields.map((p) => land.stats.get(p.id)).filter((x): x is NonNullable<typeof x> => !!x);
  const sum = (k: "head" | "calves" | "pairs") => st.reduce((n, x) => n + x[k], 0);
  const pastureAc = fields.filter((p) => p.use === "pasture").reduce((n, p) => n + (p.acres ?? 0), 0);
  const head = sum("head");
  return (
    <div className="grid grid-cols-3 gap-2">
      <Stat label="Total" value={`${Math.round(t.acres ?? 0)} ac`} />
      <Stat label="Pasture" value={`${Math.round(pastureAc)} ac`} />
      <Stat label="Parcels" value={fields.length} />
      <Stat label="Head" value={head} />
      <Stat label="Calves" value={sum("calves") || "—"} sub={sum("pairs") ? `${sum("pairs")} pairs` : undefined} />
      <Stat label="Head / acre" value={pastureAc && head ? (head / pastureAc).toFixed(2) : "—"} />
    </div>
  );
}

/* ---------- One parcel ---------- */

function PasturePanel({ land, id, herd, go, reload, safe, embedded }: { land: LandData; id: string; herd: HerdRow[] | null; go: Nav; reload: () => Promise<unknown>; safe: Safe; embedded?: boolean }) {
  const p = land.pastures.find((x) => x.id === id);
  const [name, setName] = useState(p?.name ?? "");
  const [acres, setAcres] = useState(p?.acres != null ? String(p.acres) : "");
  const [picks, setPicks] = useState<Set<string>>(new Set());
  const animals = useMemo(() => (herd ?? []).filter((a) => a.pasture_id === id).sort((a, b) => (b.birth_date ?? "").localeCompare(a.birth_date ?? "")), [herd, id]);
  if (!p) return <Back go={go} />;
  const t = land.tracts.find((x) => x.id === p.tract_id);
  const s = land.stats.get(p.id);
  const ac = p.acres ?? 0;
  const save = (patch: Partial<Pasture>) => safe(async () => { await updatePasture(p, patch); await reload(); });
  const isCalf = (a: HerdRow) => !!a.birth_date && Date.now() - new Date(a.birth_date).getTime() < 240 * 86400000;
  return (
    <>
      {!embedded && <><Back go={go} to={{ k: "tract", id: p.tract_id }} label={t?.name} />
      <input className="inline-field text-2xl font-bold text-stone-900" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== p.name && save({ name: name.trim() })} aria-label="Parcel name" /></>}
      <select className="input" value={p.use} onChange={(e) => save({ use: e.target.value as PastureUse })} aria-label="Use">
        {USES.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}
      </select>
      {p.use === "pasture" ? <>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Head" value={s?.head ?? 0} sub={s && s.head ? [s.cows && `${s.cows} cows`, s.heifers && `${s.heifers} hfrs`, s.bulls && `${s.bulls} bulls`].filter(Boolean).join(" · ") : undefined} />
          <Stat label="Pairs" value={s?.pairs || "—"} />
          <Stat label="Calves" value={s?.calves || "—"} />
          <Stat label="Avg age" value={ageText(s?.avg_age_mo)} sub="not counting calves" />
          <Stat label="Head / acre" value={ac && s?.head ? (s.head / ac).toFixed(2) : "—"} sub={ac && s?.head ? `${(ac / s.head).toFixed(1)} ac per head` : undefined} />
          {p.shape ? <Stat label="Grazeable" value={`${Math.round(ac)} ac`} />
            : <label className="rounded-xl border border-stone-200 bg-white px-3 py-2"><span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">Acres</span>
                <input className="w-full bg-transparent text-lg font-semibold outline-none" inputMode="decimal" value={acres} onChange={(e) => setAcres(e.target.value)} onBlur={() => { const n = Number(acres); if (Number.isFinite(n) && n !== p.acres) save({ acres: n || null }); }} /></label>}
          <Stat label={`Grazed ${new Date().getFullYear()}`} value={`${s?.days_year ?? 0} days`} />
          <Stat label="Grazed, all time" value={`${s?.days_total ?? 0} days`} sub={s?.tracked_since ? `since ${shortDate(s.tracked_since)}` : "starts when cattle go on"} />
          <Stat label="Last move in" value={s?.last_move ? shortDate(s.last_move) : "—"} />
        </div>
        <p className="text-xs text-stone-500">Head counts everything 8 months and older. Calves are counted on their own and don&apos;t count toward head per acre. A pair is a cow with her calf in this same pasture.</p>
        <div className="card space-y-2 p-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="h2">Cattle here ({animals.length})</h2>
            {animals.length > 0 && <button className="text-sm underline" onClick={() => setPicks(picks.size === animals.length ? new Set() : new Set(animals.map((a) => a.id)))}>{picks.size === animals.length ? "Clear" : "Select all"}</button>}
          </div>
          {picks.size > 0 && <div className="rounded-xl bg-stone-100 p-3">
            <MoveForm ids={[...picks]} compact hasCows={animals.some((a) => picks.has(a.id) && a.sex === "female")}
              onDone={async () => { setPicks(new Set()); await Promise.all([refreshHerd(true), reload()]); }} />
          </div>}
          <div className="max-h-[50vh] divide-y divide-stone-100 overflow-y-auto">
            {animals.map((a) => (
              <label key={a.id} className="flex items-center gap-3 px-1 py-1.5 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={picks.has(a.id)} onChange={() => { const n = new Set(picks); if (n.has(a.id)) n.delete(a.id); else n.add(a.id); setPicks(n); }} />
                <Link href={`/animals/${a.id}`} className="min-w-0 flex-1 truncate font-medium underline">{a.name ?? a.tattoo ?? a.reg_no ?? "(no name)"}</Link>
                <span className="shrink-0 text-xs text-stone-500">{a.tattoo} · {isCalf(a) ? "calf" : a.sex === "bull" ? "bull" : "female"} · {ageText(a.birth_date ? (Date.now() - new Date(a.birth_date).getTime()) / (30.44 * 86400000) : null)}</span>
              </label>
            ))}
            {!animals.length && <p className="px-1 py-2 text-sm text-stone-500">Nothing here. Put cattle on it from the Herd tab (tick them, then Move to pasture) or from an animal&apos;s page.</p>}
          </div>
        </div>
      </> : <p className="text-sm text-stone-600">{round1(ac)} acres of {usageLabel(p.use).toLowerCase()}. Not counted as pasture; its acres come off any pasture it sits inside.</p>}
      {!embedded && <div className="flex flex-wrap gap-2">
        {p.shape && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "gates", parentId: p.id }, { kind: "pasture", id: p.id })}><DoorOpen className="h-4 w-4" />Add or remove gates</button>}
        {p.shape && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "cutout", parentId: p.id, shape: null }, { kind: "pasture", id: p.id })}><Scissors className="h-4 w-4" />Cut out an area</button>}
        {p.shape ? <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "editShape", target: { kind: "pasture", id: p.id } })}><MapPin className="h-4 w-4" />Fix shape</button>
          : t?.shape ? <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => go({ k: "newPasture", tractId: p.tract_id, shape: null })}><Pencil className="h-4 w-4" />Draw it on the map</button> : null}
        <button className="btn-danger" onClick={() => { if (confirm(`Delete ${p.name}?${animals.length ? ` The ${animals.length} animals on it will show no pasture.` : ""} Its grazing history goes too.`)) safe(async () => { await deletePasture(p.id); await Promise.all([reload(), refreshHerd(true)]); go({ k: "tract", id: p.tract_id }); }); }}><Trash2 className="h-4 w-4" />Delete</button>
      </div>}
    </>
  );
}

/* ---------- Adding ground ---------- */

function AddGround({ land, panel, setPanel, picked, setPicked, go, reload, safe }: {
  land: LandData; panel: Extract<Panel, { k: "add" }>; setPanel: (p: Panel) => void; picked: CountyParcel[]; setPicked: (p: CountyParcel[]) => void; go: Nav; reload: () => Promise<unknown>; safe: Safe;
}) {
  const [name, setName] = useState("");
  const [tenure, setTenure] = useState<Tenure>("rented");
  const [acres, setAcres] = useState("");
  const [busy, setBusy] = useState(false);
  const cancel = () => { setPicked([]); go({ k: "list" }); };
  const shape = panel.how === "pick" ? unionAll(picked.map((p) => p.shape)) : panel.how === "draw" ? panel.shape ?? null : null;
  const ac = panel.how === "type" ? Number(acres) || null : shape ? round1(acresOf(shape)) : null;
  const ready = name.trim() && (panel.how === "type" ? true : !!shape);
  const save = () => safe(async () => {
    setBusy(true);
    try {
      const id = await addTract({ name: name.trim(), tenure, acres: ac, shape, county: picked[0]?.county ?? null, source: panel.how === "pick" ? "county_records" : "manual", parcels: panel.how === "pick" ? picked : [] });
      setPicked([]); await reload(); go({ k: "tract", id }, { kind: "tract", id });
    } finally { setBusy(false); }
  });
  return (
    <>
      <div className="flex items-center justify-between"><h1 className="h1">Add farm</h1><button className="p-2 text-stone-500" onClick={cancel} aria-label="Cancel"><X className="h-5 w-5" /></button></div>
      {!panel.how && <div className="space-y-2">
        <Choice title="Tap it on the map" body="Find the farm on the aerial photo and tap each county parcel. Fills in the lines and acres for you." onClick={() => setPanel({ k: "add", how: "pick" })} />
        <Choice title="Draw it" body="Trace the outline yourself on the photo." onClick={() => setPanel({ k: "add", how: "draw", shape: null })} />
        <Choice title="Just type it in" body="A name and the acres. No map." onClick={() => setPanel({ k: "add", how: "type" })} />
      </div>}
      {panel.how && <div className="space-y-3">
        {panel.how === "pick" && <div className="card space-y-2 p-3 text-sm">
          <p className="font-semibold">{picked.length ? `${picked.length} parcel${picked.length === 1 ? "" : "s"} · ${round1(picked.reduce((s, p) => s + p.acres, 0))} ac` : "Tap a parcel on the map."}</p>
          {picked.map((p) => <div key={p.key} className="flex justify-between gap-2 text-xs text-stone-600"><span className="truncate">{p.county} {p.parcel_no} · {p.deed_holder}</span><span className="tabular-nums">{p.acres} ac</span></div>)}
          {picked.length > 0 && <p className="text-xs text-stone-400">Owner names are from 2017 county records.</p>}
        </div>}
        {panel.how === "draw" && <p className="text-sm text-stone-600">{shape ? `Drawn: ${ac} acres.` : "Draw the outline on the map."} {shape && <button className="underline" onClick={() => setPanel({ k: "add", how: "draw", shape: null })}>Draw again</button>}</p>}
        <label className="block"><span className="label">Name</span><input className="input" placeholder="e.g. Bell Farm" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block"><span className="label">Ownership</span>
          <select className="input" value={tenure} onChange={(e) => setTenure(e.target.value as Tenure)}>{TENURES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
        {panel.how === "type" && <label className="block"><span className="label">Acres</span><input className="input" inputMode="decimal" value={acres} onChange={(e) => setAcres(e.target.value)} /></label>}
        <div className="flex gap-2">
          <button className="btn" disabled={!ready || busy} onClick={save}><Check className="h-4 w-4" />{busy ? "Saving…" : "Save farm"}</button>
          <button className="btn-ghost" onClick={() => { setPicked([]); setPanel({ k: "add", how: null }); }}>Back</button>
          <button className="btn-ghost" onClick={cancel}>Cancel</button>
        </div>
      </div>}
      <p className="text-xs text-stone-400">{land.tracts.length} farms so far.</p>
    </>
  );
}

/** Placing gates: every tap on the parcel's edge adds one. */
function GatesPanel({ land, parentId, done, reload, safe }: { land: LandData; parentId: string; done: () => void; reload: () => Promise<unknown>; safe: Safe }) {
  const parent = land.pastures.find((x) => x.id === parentId);
  const gates = land.gates.filter((g) => g.pasture_id === parentId);
  if (!parent) return null;
  const lone = land.pastures.filter((x) => x.tract_id === parent.tract_id).length === 1;
  const name = lone ? land.tracts.find((t) => t.id === parent.tract_id)?.name ?? parent.name : parent.name;
  const last = gates[gates.length - 1];
  return (
    <>
      <h1 className="h1">Gates</h1>
      <p className="text-sm text-stone-600">Tap the edge of {name} on the map wherever there&apos;s a gate. Tap a yellow gate to take it off.</p>
      <p className="text-sm font-semibold">{gates.length} gate{gates.length === 1 ? "" : "s"} on {name}</p>
      <div className="flex gap-2">
        <button className="btn" onClick={done}><Check className="h-4 w-4" />Done</button>
        {last && <button className="btn-ghost" onClick={() => safe(async () => { await deleteGate(last.id); await reload(); })}>Undo last gate</button>}
      </div>
    </>
  );
}

/** Cut a hole in a parcel (a fenced-off pond, a lot) and save it as its own parcel. */
function CutOut({ land, panel, setPanel, go, reload, safe }: { land: LandData; panel: Extract<Panel, { k: "cutout" }>; setPanel: (p: Panel) => void; go: Nav; reload: () => Promise<unknown>; safe: Safe }) {
  const parent = land.pastures.find((x) => x.id === panel.parentId);
  const t = parent ? land.tracts.find((x) => x.id === parent.tract_id) : undefined;
  const single = parent ? land.pastures.filter((x) => x.tract_id === parent.tract_id).length === 1 : false;
  const [name, setName] = useState("");
  const [use, setUse] = useState<PastureUse>("timber");
  const [busy, setBusy] = useState(false);
  if (!parent) return <Back go={go} />;
  const from = single ? t?.name ?? parent.name : parent.name;
  const back: Panel = single ? { k: "tract", id: parent.tract_id } : { k: "pasture", id: parent.id };
  const ac = panel.shape ? round1(acresOf(panel.shape)) : null;
  const save = () => safe(async () => {
    setBusy(true);
    try { const p = await cutOutParcel(parent, panel.shape!, name.trim(), use); await reload(); go({ k: "pasture", id: p.id }, { kind: "pasture", id: p.id }); }
    finally { setBusy(false); }
  });
  return (
    <>
      <Back go={go} to={back} label={from} />
      <h1 className="h1">Cut out an area</h1>
      <p className="text-sm text-stone-600">{panel.shape ? `Cut out: ${ac} acres. It comes out of ${from} and becomes its own parcel.` : `Draw around the spot inside ${from} (a fenced-off pond, a lot). Esc cancels.`} {panel.shape && <button className="underline" onClick={() => setPanel({ ...panel, shape: null })}>Draw again</button>}</p>
      <label className="block"><span className="label">Name</span><input className="input" placeholder="e.g. West pond" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block"><span className="label">What is it</span>
        <select className="input" value={use} onChange={(e) => setUse(e.target.value as PastureUse)}>{USES.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}</select></label>
      <div className="flex gap-2">
        <button className="btn" disabled={busy || !name.trim() || !panel.shape} onClick={save}><Check className="h-4 w-4" />{busy ? "Saving…" : "Save"}</button>
        <button className="btn-ghost" onClick={() => go(back)}>Cancel</button>
      </div>
    </>
  );
}

function NewPasture({ land, panel, setPanel, go, reload, safe }: { land: LandData; panel: Extract<Panel, { k: "newPasture" }>; setPanel: (p: Panel) => void; go: Nav; reload: () => Promise<unknown>; safe: Safe }) {
  const t = land.tracts.find((x) => x.id === panel.tractId);
  const [name, setName] = useState("");
  const [use, setUse] = useState<PastureUse>("pasture");
  const [acres, setAcres] = useState("");
  const [busy, setBusy] = useState(false);
  const noMap = !t?.shape;
  const ac = panel.shape ? round1(acresOf(panel.shape)) : Number(acres) || null;
  const save = () => safe(async () => {
    setBusy(true);
    try { const p = await addPasture({ tract_id: panel.tractId, name: name.trim(), use, shape: panel.shape, acres: ac }, land); await reload(); go({ k: "pasture", id: p.id }, { kind: "pasture", id: p.id }); }
    finally { setBusy(false); }
  });
  return (
    <>
      <Back go={go} to={{ k: "tract", id: panel.tractId }} label={t?.name} />
      <h1 className="h1">New parcel</h1>
      {!noMap && <p className="text-sm text-stone-600">{panel.shape ? `Drawn: ${ac} acres.` : "Draw it on the map, inside the yellow line."} {panel.shape && <button className="underline" onClick={() => setPanel({ ...panel, shape: null })}>Draw again</button>}</p>}
      <label className="block"><span className="label">Name</span><input className="input" placeholder="e.g. West 80" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block"><span className="label">What is it</span>
        <select className="input" value={use} onChange={(e) => setUse(e.target.value as PastureUse)}>{USES.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}</select></label>
      {noMap && <label className="block"><span className="label">Acres</span><input className="input" inputMode="decimal" value={acres} onChange={(e) => setAcres(e.target.value)} /></label>}
      <div className="flex gap-2">
        <button className="btn" disabled={busy || !name.trim() || (!noMap && !panel.shape)} onClick={save}><Check className="h-4 w-4" />{busy ? "Saving…" : "Save"}</button>
        <button className="btn-ghost" onClick={() => go({ k: "tract", id: panel.tractId }, { kind: "tract", id: panel.tractId })}>Cancel</button>
      </div>
    </>
  );
}

function EditShape({ land, target, go, reload, safe, editApi }: { land: LandData; target: NonNullable<Sel>; go: Nav; reload: () => Promise<unknown>; safe: Safe; editApi: React.RefObject<EditApi | null> }) {
  const back: Panel = target.kind === "tract" ? { k: "tract", id: target.id } : { k: "pasture", id: target.id };
  const save = () => safe(async () => {
    const g = editApi.current?.shape();
    if (!g) return;
    if (target.kind === "tract") {
      await updateTract(target.id, { shape: g, acres: round1(acresOf(g)) });
      const mine = land.pastures.filter((x) => x.tract_id === target.id);
      if (mine.length === 1) await updatePasture(mine[0], { shape: g });
    }
    else {
      const p = land.pastures.find((x) => x.id === target.id)!;
      const t = land.tracts.find((x) => x.id === p.tract_id);
      const clipped = clipTo(g, t?.shape ?? null);
      if (!clipped) throw new Error("The new shape ended up outside the farm.");
      await updatePasture(p, { shape: clipped });
    }
    await reload(); go(back);
  });
  return (
    <>
      <h1 className="h1">Fix the shape</h1>
      <p className="text-sm text-stone-600">Drag a corner to move it. Drag the small dot in the middle of a side to add a corner. Right-click (or long-press) a corner to remove it.</p>
      <div className="flex gap-2"><button className="btn" onClick={save}><Check className="h-4 w-4" />Save shape</button><button className="btn-ghost" onClick={() => go(back)}>Cancel</button></div>
    </>
  );
}

/* ---------- Small bits ---------- */

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-3 py-2">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums text-stone-900">{value}</div>
      {sub && <div className="text-[11px] leading-tight text-stone-500">{sub}</div>}
    </div>
  );
}
function Tag({ tenure }: { tenure: Tenure }) {
  const tone = tenure === "owned" ? "bg-yellow-50 text-yellow-800 ring-yellow-200" : tenure === "rented" ? "bg-sky-50 text-sky-800 ring-sky-200" : "bg-stone-100 text-stone-500 ring-stone-200";
  return <span className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tone}`}>{tenureLabel(tenure)}</span>;
}
function Back({ go, to = { k: "list" }, label = "All farms" }: { go: Nav; to?: Panel; label?: string }) {
  return <button className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900" onClick={() => go(to, to.k === "list" ? "all" : to.k === "tract" ? { kind: "tract", id: to.id } : undefined)}><ArrowLeft className="h-4 w-4" />{label}</button>;
}
function Choice({ title, body, onClick }: { title: string; body: string; onClick: () => void }) {
  return <button onClick={onClick} className="card w-full p-4 text-left hover:border-stone-300"><div className="font-semibold text-stone-900">{title}</div><div className="text-sm text-stone-500">{body}</div></button>;
}
