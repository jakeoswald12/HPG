"use client";
import AnimalNotes from "@/components/AnimalNotes";
import { PAGE_SIZE, Pager, TableBox } from "@/components/DataTable";
import { SALE_YEAR, cachedLineup, saleLineup, type Lineup } from "@/lib/sale";
import { useMe } from "@/lib/hooks";
import { JAKE_EMAIL } from "@/lib/config";
import { shortDate } from "@/lib/format";
import { Segmented } from "@/components/DataTable";
import BulletText from "@/components/BulletText";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { HA } from "@/lib/analytics";
import { descriptionsYear, herdAnalytics, peek } from "@/lib/preload";
import { useSortable, SortTh } from "@/components/Sortable";

type Desc = { id: string; animal_id: string | null; sale_year: number; lot_number: string | null; kind: "catalog" | "ai_option" | "final"; option_no: number | null; angle: string | null; body: string; facts: { check?: string[] } | null; created_at: string };
type Facts = Record<string, unknown> & { breed_standing_highlights?: string[] };
type Status = "approved" | "drafted" | "pending";

const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
const ANGLE: Record<string, string> = { pedigree: "Cow family & pedigree", numbers: "The numbers", fit: "What kind of bull he is" };

function setUrl(params: Record<string, string | null>) {
  const u = new URL(window.location.href);
  Object.entries(params).forEach(([k, v]) => (v == null ? u.searchParams.delete(k) : u.searchParams.set(k, v)));
  window.history.replaceState(null, "", u.toString());
}

export default function Descriptions() {
  const year = SALE_YEAR; // always the upcoming sale
  const me = useMe();
  const isJake = me?.email === JAKE_EMAIL; // the style guide is Jake's tool, hidden from Brian
  const [lineup, setLineup] = useState<Lineup | undefined>(() => cachedLineup());
  useEffect(() => { saleLineup().then(setLineup).catch(() => {}); }, []);
  const [herd, setHerd] = useState<HA[] | null>(() => peek<HA[]>("herdAnalytics") ?? null);
  const [, setCatalogIds] = useState<Map<string, string>>(new Map());
  const [descs, setDescs] = useState<Desc[]>([]);
  const [view, setView] = useState<"review" | "table">("review");
  const [idx, setIdx] = useState(0);
  const [wantId, setWantId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | Status>("all");
  const [tpage, setTpage] = useState(0);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [style, setStyle] = useState<{ guide: string; stats: { median: number; n: number } | null; created_at: string } | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [busyStyle, setBusyStyle] = useState(false);
  const [corpus, setCorpus] = useState(0);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("view") === "table") setView("table");
    if (p.get("bull")) setWantId(p.get("bull"));
    herdAnalytics().then(setHerd);
  }, []);

  // This sale year's drafts come from the app-wide cache; any action here reloads them fresh.
  type Bundle = { descs: Desc[]; catalog: { animal_id: string; lot_number: string }[]; style: typeof style; corpus: number };
  const apply = useCallback((b: Bundle) => {
    setDescs(b.descs); setCatalogIds(new Map(b.catalog.map((c) => [c.animal_id, c.lot_number]))); setStyle(b.style); setCorpus(b.corpus);
  }, []);
  // Opening the tab shows the saved copy instantly, then always refetches (drafts change often).
  const reload = useCallback(async (showCached = false) => {
    if (showCached) { const c = peek<Bundle>(`descriptions:${year}`); if (c) apply(c); }
    apply(await descriptionsYear<Desc, NonNullable<typeof style>>(year, true) as Bundle);
  }, [year, apply]);
  useEffect(() => { reload(true); }, [reload]);

  // The sale group: bulls marked In for the upcoming sale (Herd tab → Bulls), in lot order (Sale Order tab).
  const lots = useMemo(() => new Map([...(lineup?.values() ?? [])].filter((r) => r.in_sale && r.lot_number != null).map((r) => [r.animal_id, String(r.lot_number)])), [lineup]);
  const bulls = useMemo(() => {
    if (!herd || !lineup) return [];
    return herd.filter((x) => lineup.get(x.id)?.in_sale)
      .sort((x, y) => (Number(lots.get(x.id)) || 1e9) - (Number(lots.get(y.id)) || 1e9) || (x.tattoo ?? "").localeCompare(y.tattoo ?? ""));
  }, [herd, lineup, lots]);

  useEffect(() => {
    if (!wantId || !bulls.length) return;
    const i = bulls.findIndex((b) => b.id === wantId);
    if (i >= 0) setIdx(i);
    setWantId(null);
  }, [wantId, bulls]);

  const status = (id: string): Status => descs.some((d) => d.animal_id === id && d.kind === "final") ? "approved" : descs.some((d) => d.animal_id === id && d.kind === "ai_option") ? "drafted" : "pending";
  const counts = { approved: bulls.filter((b) => status(b.id) === "approved").length, drafted: bulls.filter((b) => status(b.id) === "drafted").length };
  const notDrafted = bulls.length - counts.approved - counts.drafted;
  const cur = bulls[Math.min(idx, Math.max(bulls.length - 1, 0))];

  useEffect(() => { if (cur) setUrl({ bull: view === "review" ? cur.id : null, view: view === "table" ? "table" : null, year: null }); }, [cur, view]);

  const go = useCallback((d: number) => setIdx((i) => Math.max(0, Math.min(bulls.length - 1, i + d))), [bulls.length]);
  useEffect(() => {
    if (view !== "review") return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT") return;
      if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [view, go]);

  const draft = async (id: string, extra?: string) => {
    const r = await fetch("/api/descriptions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "draft", animal_id: id, sale_year: year, extra }) });
    const j = await r.json().catch(() => ({ error: `Drafting failed (${r.status})` })); if (!r.ok) throw new Error(j.error ?? "Drafting failed");
    return j;
  };
  const draftMissing = async () => {
    const todo = bulls.filter((b) => status(b.id) === "pending");
    setBulk({ done: 0, total: todo.length });
    for (let i = 0; i < todo.length; i++) { try { await draft(todo[i].id); } catch { /* keep going */ } setBulk({ done: i + 1, total: todo.length }); if (i % 5 === 4) reload(); }
    setBulk(null); reload();
  };
  const exportCsv = () => {
    const rows = [["Lot", "Tattoo", "Name", "Registration", "Description"]];
    bulls.forEach((b) => { const f = descs.find((d) => d.animal_id === b.id && d.kind === "final"); if (f) rows.push([lots.get(b.id) ?? "", b.tattoo ?? "", b.name ?? "", `${b.association ?? ""} ${b.reg_no ?? ""}`.trim(), f.body]); });
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `hpg-${year}-bull-descriptions.csv`; a.click();
  };
  const rebuildStyle = async () => {
    setBusyStyle(true);
    const r = await fetch("/api/descriptions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "style" }) });
    const j = await r.json().catch(() => ({})); setBusyStyle(false);
    if (!r.ok) alert(j.error ?? "Could not build the style guide"); else { setStyleOpen(true); reload(); }
  };
  useEffect(() => { setTpage(0); }, [q, show]);
  const openBull = (id: string) => { const i = bulls.findIndex((b) => b.id === id); if (i >= 0) setIdx(i); setView("review"); window.scrollTo(0, 0); };

  const shown = bulls.filter((b) => (show === "all" || status(b.id) === show) && (!q || [b.name, b.tattoo, b.reg_no, b.sire_label, lots.get(b.id)].some((s) => (s ?? "").toLowerCase().includes(q.toLowerCase()))));
  const SORDER: Record<Status, number> = { pending: 0, drafted: 1, approved: 2 };
  const ds = useSortable(shown, { lot: (b) => { const v = lots.get(b.id); return v == null ? bulls.indexOf(b) + 1 : (Number(v) || String(v)); }, tattoo: (b) => b.tattoo, name: (b) => b.name, sire: (b) => b.sire_label, status: (b) => SORDER[status(b.id)] });

  return (
    <div className={`mx-auto flex w-full max-w-[1800px] flex-col gap-5 px-4 py-6 md:px-5 md:py-8 ${view === "table" ? "md:h-dvh" : ""}`}>
      <h1 className="h1 page-title">Bull descriptions</h1>
      {(view === "review" || isJake) && (
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {view === "review" && <button type="button" className="text-sm font-medium text-stone-600 underline-offset-4 hover:text-stone-900 hover:underline" onClick={() => setView("table")}>← Back to all bulls table</button>}
          {isJake && <button className="btn-ghost ml-auto min-h-9 py-1.5 text-sm" onClick={() => setStyleOpen((s) => !s)}>Brian&apos;s style guide</button>}
        </div>
      )}

      {isJake && (styleOpen || (!style && corpus > 0)) && (
        <div className="card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="h2">How Brian writes</h2>
            <button className="btn-ghost" disabled={busyStyle || corpus < 10} onClick={rebuildStyle}>{busyStyle ? "Reading his past descriptions…" : style ? "Rebuild from all past descriptions" : "Build style guide"}</button>
          </div>
          {style ? <>
            <div className="text-xs text-stone-500">Built {new Date(style.created_at).toLocaleDateString()} from {style.stats?.n ?? "—"} descriptions · typical length {style.stats?.median ?? "—"} words. Every draft follows this guide plus real examples of his writing.</div>
            <div className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-stone-50 p-3 text-sm">{style.guide}</div>
          </> : <p className="text-sm text-stone-600">Build the style guide before drafting.</p>}
        </div>
      )}

      {!herd ? <div className="card text-sm">Loading bulls…</div> : !bulls.length ? (
        <div className="card text-sm text-stone-600">No bulls are marked In for the {year} sale yet. Mark them on the Herd tab (Bulls).</div>
      ) : view === "table" ? (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <input className="input max-w-xs" placeholder="Search lot, tattoo, name, sire" value={q} onChange={(e) => setQ(e.target.value)} />
            <Segmented size="sm" label="Show" value={show} onChange={setShow} options={[["all", `All ${bulls.length}`], ["pending", `Not drafted ${notDrafted}`], ["drafted", `Pending ${counts.drafted}`], ["approved", `Approved ${counts.approved}`]] as const} />
            <Progress done={counts.approved} total={bulls.length} className="min-w-56 flex-1" />
            <div className="flex gap-2">
              <button className="btn-ghost" disabled={!counts.approved} onClick={exportCsv}>Export approved (CSV)</button>
              <button className="btn" disabled={!!bulk || !style || !notDrafted} onClick={draftMissing}>{bulk ? `Drafting ${bulk.done}/${bulk.total}…` : `Draft all missing (${notDrafted})`}</button>
            </div>
          </div>
          <TableBox resetKey={`${tpage}|${q}|${show}`}>
            <table className="grid-t">
              <thead><tr>
                <SortTh k="lot" sort={ds.sort} onSort={ds.toggle}>Lot</SortTh><SortTh k="tattoo" sort={ds.sort} onSort={ds.toggle}>Tattoo</SortTh><SortTh k="name" sort={ds.sort} onSort={ds.toggle}>Name</SortTh><SortTh k="sire" sort={ds.sort} onSort={ds.toggle}>Sire</SortTh><th>Description</th><SortTh k="status" sort={ds.sort} onSort={ds.toggle}>Status</SortTh>
              </tr></thead>
              <tbody>
                {ds.sorted.slice(tpage * PAGE_SIZE, (tpage + 1) * PAGE_SIZE).map((b) => { const s = status(b.id); const f = descs.find((d) => d.animal_id === b.id && d.kind === "final"); return (
                  <tr key={b.id} onClick={() => openBull(b.id)} className="cursor-pointer align-top">
                    <td className="font-semibold tabular-nums">{lots.get(b.id) ?? "—"}</td>
                    <td className="tabular-nums">{b.tattoo}</td>
                    <td className="whitespace-nowrap font-medium">{b.name}</td>
                    <td className="max-w-48 truncate text-stone-600">{b.sire_label}</td>
                    <td className="wrap max-w-md text-stone-600"><span className="line-clamp-2">{f?.body ?? (s === "drafted" ? "3 drafts waiting for review" : "—")}</span></td>
                    <td><StatusPill s={s} /></td>
                  </tr>); })}
                {!shown.length && <tr><td colSpan={6} className="py-6 text-center text-stone-500">No bulls here.</td></tr>}
              </tbody>
            </table>
          </TableBox>
          <Pager page={tpage} total={shown.length} onPage={setTpage} noun="bulls" />
        </>
      ) : cur ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Progress done={counts.approved} total={bulls.length} className="min-w-56 flex-1" />
            <PrevNext idx={idx} n={bulls.length} go={go} />
          </div>
          <Review key={cur.id + year} bull={cur} lot={lots.get(cur.id) ?? null} year={year} descs={descs.filter((d) => d.animal_id === cur.id)}
            canDraft={!!style} draft={draft} onChanged={reload} />
          <div className="flex justify-end"><PrevNext idx={idx} n={bulls.length} go={go} /></div>
        </>
      ) : null}
    </div>
  );
}

/** Approved-so-far bar: a grey track with the filled share, and "27 of 176 approved". */
function Progress({ done, total, className = "" }: { done: number; total: number; className?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className={`flex items-center gap-3 text-sm ${className}`}>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="shrink-0 tabular-nums text-stone-600"><b className="text-stone-900">{done}</b> of {total} approved</span>
    </div>
  );
}

function PrevNext({ idx, n, go }: { idx: number; n: number; go: (d: number) => void }) {
  return (
    <div className="flex shrink-0 gap-2">
      <button className="btn-ghost" disabled={idx === 0} onClick={() => go(-1)}>← Previous</button>
      <button className="btn" disabled={idx >= n - 1} onClick={() => go(1)}>Next →</button>
    </div>
  );
}

function StatusPill({ s }: { s: Status }) {
  return s === "approved" ? <span className="rounded-lg bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Approved</span>
    : s === "drafted" ? <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Pending</span>
    : <span className="rounded-lg bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">Not drafted</span>;
}

function Review({ bull, lot, year, descs, canDraft, draft, onChanged }: { bull: HA; lot: string | null; year: number; descs: Desc[]; canDraft: boolean; draft: (id: string, extra?: string) => Promise<{ facts: Facts }>; onChanged: () => void }) {
  const sb = supabase();
  const options = descs.filter((d) => d.kind === "ai_option").sort((a, b) => (a.option_no ?? 0) - (b.option_no ?? 0));
  const final = descs.find((d) => d.kind === "final") ?? null;
  const chosen = final ? (options.find((o) => o.option_no === final.option_no) ?? null) : null;
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [finalText, setFinalText] = useState(final?.body ?? "");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [history, setHistory] = useState<{ sale_year: number; body: string; name: string | null; who: string }[]>([]);
  const auto = useRef(false);

  useEffect(() => { setTexts(Object.fromEntries(options.map((o) => [o.id, o.body]))); }, [options.map((o) => o.id + o.body).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFinalText(final?.body ?? ""); }, [final?.id, final?.body]);

  useEffect(() => {
    (async () => {
      const out: typeof history = [];
      const mine = await sb.from("bull_descriptions").select("sale_year,body,catalog_lots(name)").eq("kind", "catalog").eq("animal_id", bull.id);
      (mine.data ?? []).forEach((r: { sale_year: number; body: string; catalog_lots: { name: string | null } | null }) => out.push({ sale_year: r.sale_year, body: r.body, name: r.catalog_lots?.name ?? null, who: "This bull" }));
      if (bull.sire_id) {
        const { data: sire } = await sb.from("animals").select("reg_no,name").eq("id", bull.sire_id).maybeSingle();
        if (sire?.reg_no) { const s = await sb.from("bull_descriptions").select("sale_year,body").eq("kind", "catalog").eq("source", `reg:${sire.reg_no}`).order("sale_year", { ascending: false }).limit(1);
          (s.data ?? []).forEach((r: { sale_year: number; body: string }) => out.push({ ...r, name: sire.name, who: "His sire" })); }
        const { data: sons } = await sb.from("animals").select("id").eq("sire_id", bull.sire_id).neq("id", bull.id).limit(200);
        const ids = (sons ?? []).map((x: { id: string }) => x.id);
        if (ids.length) { const s = await sb.from("bull_descriptions").select("sale_year,body,catalog_lots(name)").eq("kind", "catalog").in("animal_id", ids).order("sale_year", { ascending: false }).limit(4);
          (s.data ?? []).forEach((r: { sale_year: number; body: string; catalog_lots: { name: string | null } | null }) => out.push({ sale_year: r.sale_year, body: r.body, name: r.catalog_lots?.name ?? null, who: "Paternal brother" })); }
      }
      setHistory(out);
    })();
  }, [bull.id, bull.sire_id, year]); // eslint-disable-line react-hooks/exhaustive-deps

  const flash = (m: string) => { setSaved(m); setTimeout(() => setSaved(null), 1800); };

  const run = useCallback(async () => {
    setBusy(true); setErr(null);
    try { const j = await draft(bull.id); setFacts(j.facts); onChanged(); }
    catch (e) { setErr(String((e as Error).message)); }
    setBusy(false);
  }, [bull.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A bull with no drafts yet gets them written as soon as he's opened.
  useEffect(() => { if (!auto.current && canDraft && options.length === 0 && !final) { auto.current = true; run(); } }, [canDraft, options.length, final, run]);

  const writeFinal = async (body: string, option_no: number | null) => {
    const { data: me } = await sb.auth.getUser();
    if (final) await sb.from("bull_descriptions").update({ body, option_no, updated_at: new Date().toISOString() }).eq("id", final.id);
    else await sb.from("bull_descriptions").insert({ animal_id: bull.id, sale_year: year, lot_number: lot, kind: "final", body, option_no, source: "brian", created_by: me.user?.email });
  };

  // Edits to an option are kept on that option; if it's the chosen one, the approved description follows.
  const saveOption = async (o: Desc) => {
    const body = texts[o.id] ?? o.body;
    if (body === o.body) return;
    await sb.from("bull_descriptions").update({ body, updated_at: new Date().toISOString() }).eq("id", o.id);
    if (chosen?.id === o.id) await writeFinal(body, o.option_no);
    flash("Saved"); onChanged();
  };
  const choose = async (o: Desc) => {
    if (chosen?.id === o.id) { await sb.from("bull_descriptions").delete().eq("id", final!.id); flash("Unselected"); onChanged(); return; }
    const body = texts[o.id] ?? o.body;
    if (body !== o.body) await sb.from("bull_descriptions").update({ body, updated_at: new Date().toISOString() }).eq("id", o.id);
    await writeFinal(body, o.option_no); flash("Approved"); onChanged();
  };
  const saveOwn = async () => { await writeFinal(finalText, null); flash("Approved"); onChanged(); };

  return (
    <div className="space-y-4">
      <div className="card space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold">{lot && <span className="rounded-md bg-stone-100 px-2 py-0.5 text-sm font-semibold text-stone-600">Lot {lot}</span>}{bull.name ?? bull.tattoo}</h2>
          <div className="flex items-center gap-3">
            {saved && <span className="text-sm font-semibold text-green-700">{saved} ✓</span>}
            <StatusPill s={final ? "approved" : options.length ? "drafted" : "pending"} />
            <Link className="text-sm underline" href={`/animals/${bull.id}`}>Full record</Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-y-1 text-sm text-stone-600">
          {([["Tattoo", bull.tattoo], ["Reg", `${bull.association ?? ""} ${bull.reg_no ?? ""}`.trim()], ["Born", shortDate(bull.birth_date)], ["Sire", bull.sire_label], ["Dam", bull.dam_label]] as [string, string | null][])
            .map(([k, v], i) => <span key={k} className={`whitespace-nowrap ${i ? "ml-4 border-l border-stone-300 pl-4" : ""}`}><b className="font-semibold text-stone-900">{k}:</b> {v || "—"}</span>)}
        </div>
        {facts?.breed_standing_highlights?.length ? <div className="text-xs text-stone-500">Breed standing the drafts may cite: {facts.breed_standing_highlights.join(" · ")}</div> : null}
      </div>

      {busy && !options.length ? <div className="card text-sm text-stone-600">Writing three options in Brian&apos;s voice… (about 20–40 seconds)</div>
        : !options.length && !final ? (
          <div className="card space-y-2 text-sm">
            {err ? <div className="text-red-700">{err}</div> : <div className="text-stone-600">{canDraft ? "No drafts yet." : "Build Brian's style guide first (button at the top)."}</div>}
            <button className="btn" disabled={busy || !canDraft} onClick={run}>Draft 3 options</button>
          </div>
        ) : null}

      {options.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-3">
          {options.map((o) => { const on = chosen?.id === o.id; const t = texts[o.id] ?? o.body; return (
            <div key={o.id} className={`flex flex-col gap-2 rounded-xl border-2 p-4 transition-colors ${on ? "border-green-500 bg-green-50" : "border-stone-200 bg-white"}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">Option {o.option_no} · {ANGLE[o.angle ?? ""] ?? o.angle}</span>
                <span className="text-xs text-stone-400">{words(t)} words</span>
              </div>
              <BulletText className={`min-h-56 w-full flex-1 resize-y rounded-lg border p-2 text-sm leading-relaxed outline-none focus:ring-2 ${on ? "border-green-300 bg-white/70 focus:ring-green-200" : "border-transparent hover:border-stone-200 focus:border-stone-300 focus:ring-stone-100"}`}
                value={t} onChange={(v) => setTexts((s) => ({ ...s, [o.id]: v }))} onBlur={() => saveOption(o)} aria-label={`Option ${o.option_no}`} />
              {o.facts?.check?.length ? <div className="rounded bg-amber-50 p-2 text-xs text-amber-900">Double-check: {o.facts.check.join("; ")}</div> : null}
              <button className={on ? "inline-flex items-center justify-center rounded-lg border border-green-600 bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700" : "btn-ghost"} onClick={() => choose(o)}>
                {on ? "✓ Selected — click to unselect" : "Select this one"}</button>
            </div>); })}
        </div>
      )}

      {final && !chosen && (
        <div className="space-y-2 rounded-xl border-2 border-green-500 bg-green-50 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-green-800">Approved description (written by hand)</div>
          <BulletText className="min-h-40 w-full rounded-lg border border-green-300 bg-white/70 p-2 text-sm leading-relaxed" value={finalText} onChange={setFinalText} onBlur={() => finalText !== final.body && saveOwn()} />
        </div>
      )}

      {/* Brian's notes on this bull: saved to the animal's record, used by every draft. Add, edit or delete any time, then redraft. */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="h2">Brian&apos;s notes on this bull</h2>
            <p className="text-sm text-stone-500">Looks, structure, feet, disposition, what sort of buyer he&apos;s suited for, etc.</p>
          </div>
          <button className="btn shrink-0" disabled={busy || !canDraft} onClick={run}>{busy ? "Writing three options…" : options.length ? "Redraft 3 options" : "Draft 3 options"}</button>
        </div>
        <AnimalNotes animalId={bull.id} placeholder="Type here to add a note" />
        {err && (options.length > 0 || final) && <div className="text-sm text-red-700">{err}</div>}
      </div>

      {history.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">What Brian has written before about this bull, his sire and brothers ({history.length})</summary>
          <div className="mt-3 space-y-3">
            {history.map((h, i) => <div key={i} className="border-l-2 border-stone-200 pl-3 text-sm"><div className="text-xs font-semibold text-stone-500">{h.who} · {h.sale_year} sale book{h.name ? ` · ${h.name}` : ""}</div><p className="whitespace-pre-wrap">{h.body}</p></div>)}
          </div>
        </details>
      )}
    </div>
  );
}
