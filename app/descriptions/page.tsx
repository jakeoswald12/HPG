"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { loadHerd, type HA } from "@/lib/analytics";
import { useSortable, SortTh } from "@/components/Sortable";

type Desc = { id: string; animal_id: string | null; sale_year: number; lot_number: string | null; kind: "catalog" | "ai_option" | "final"; option_no: number | null; angle: string | null; body: string; facts: { check?: string[] } | null; created_at: string };
type Facts = Record<string, unknown> & { breed_standing_highlights?: string[] };
type Status = "approved" | "drafted" | "pending";

const nextSale = () => { const d = new Date(); return d.getMonth() >= 2 ? d.getFullYear() + 1 : d.getFullYear(); };
const win = (s: number): [string, string] => [`${s - 2}-08-01`, `${s - 1}-07-31`];
const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
const ANGLE: Record<string, string> = { pedigree: "Cow family & pedigree", numbers: "The numbers", fit: "What kind of bull he is" };

function setUrl(params: Record<string, string | null>) {
  const u = new URL(window.location.href);
  Object.entries(params).forEach(([k, v]) => (v == null ? u.searchParams.delete(k) : u.searchParams.set(k, v)));
  window.history.replaceState(null, "", u.toString());
}

export default function Descriptions() {
  const [year, setYear] = useState(nextSale());
  const [herd, setHerd] = useState<HA[] | null>(null);
  const [catalogIds, setCatalogIds] = useState<Map<string, string>>(new Map());
  const [descs, setDescs] = useState<Desc[]>([]);
  const [view, setView] = useState<"review" | "table">("review");
  const [idx, setIdx] = useState(0);
  const [wantId, setWantId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | Status>("all");
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [style, setStyle] = useState<{ guide: string; stats: { median: number; n: number } | null; created_at: string } | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [busyStyle, setBusyStyle] = useState(false);
  const [corpus, setCorpus] = useState(0);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("year")) setYear(+p.get("year")!);
    if (p.get("view") === "table") setView("table");
    if (p.get("bull")) setWantId(p.get("bull"));
    loadHerd().then(setHerd);
  }, []);

  const reload = useCallback(async () => {
    const sb = supabase();
    const { data } = await sb.from("bull_descriptions").select("id,animal_id,sale_year,lot_number,kind,option_no,angle,body,facts,created_at").eq("sale_year", year).in("kind", ["ai_option", "final"]);
    setDescs((data ?? []) as Desc[]);
    const { data: cl } = await sb.from("catalog_lots").select("animal_id,lot_number").eq("sale_year", year).not("animal_id", "is", null);
    setCatalogIds(new Map((cl ?? []).map((c: { animal_id: string; lot_number: string }) => [c.animal_id, c.lot_number])));
    const { data: st } = await sb.from("description_style").select("guide,stats,created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
    setStyle(st as never);
    const { count } = await sb.from("bull_descriptions").select("id", { count: "exact", head: true }).eq("kind", "catalog");
    setCorpus(count ?? 0);
  }, [year]);
  useEffect(() => { reload(); }, [reload]);

  // The sale group: the published sale book if there is one, otherwise HPG bulls born in that sale's window.
  const bulls = useMemo(() => {
    if (!herd) return [];
    const [a, b] = win(year);
    const inBook = catalogIds.size > 0;
    return herd.filter((x) => x.sex === "bull" && (inBook ? catalogIds.has(x.id) : (x.birth_date ?? "") >= a && (x.birth_date ?? "") <= b && x.herd))
      .sort((x, y) => inBook ? Number(catalogIds.get(x.id)) - Number(catalogIds.get(y.id)) : (x.tattoo ?? "").localeCompare(y.tattoo ?? ""));
  }, [herd, year, catalogIds]);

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

  useEffect(() => { if (cur) setUrl({ bull: view === "review" ? cur.id : null, view: view === "table" ? "table" : null, year: String(year) }); }, [cur, view, year]);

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
    bulls.forEach((b) => { const f = descs.find((d) => d.animal_id === b.id && d.kind === "final"); if (f) rows.push([catalogIds.get(b.id) ?? "", b.tattoo ?? "", b.name ?? "", `${b.association ?? ""} ${b.reg_no ?? ""}`.trim(), f.body]); });
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `hpg-${year}-bull-descriptions.csv`; a.click();
  };
  const rebuildStyle = async () => {
    setBusyStyle(true);
    const r = await fetch("/api/descriptions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "style" }) });
    const j = await r.json().catch(() => ({})); setBusyStyle(false);
    if (!r.ok) alert(j.error ?? "Could not build the style guide"); else { setStyleOpen(true); reload(); }
  };
  const openBull = (id: string) => { const i = bulls.findIndex((b) => b.id === id); if (i >= 0) setIdx(i); setView("review"); window.scrollTo(0, 0); };

  const shown = bulls.filter((b) => (show === "all" || status(b.id) === show) && (!q || [b.name, b.tattoo, b.reg_no, b.sire_label, catalogIds.get(b.id)].some((s) => (s ?? "").toLowerCase().includes(q.toLowerCase()))));
  const SORDER: Record<Status, number> = { pending: 0, drafted: 1, approved: 2 };
  const ds = useSortable(shown, { lot: (b) => { const v = catalogIds.get(b.id); return v == null ? bulls.indexOf(b) + 1 : (Number(v) || String(v)); }, tattoo: (b) => b.tattoo, name: (b) => b.name, sire: (b) => b.sire_label, status: (b) => SORDER[status(b.id)] });

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-6 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1 page-title">Bull descriptions</h1>
          <p className="text-sm text-stone-500">Three drafts per bull in Brian&apos;s voice, learned from {corpus.toLocaleString()} descriptions he wrote for past sale books. Edit any of them, pick the one you like, move to the next bull.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-44" value={year} onChange={(e) => { setYear(+e.target.value); setIdx(0); }}>
            {Array.from({ length: 6 }, (_, i) => nextSale() - i).map((y) => <option key={y} value={y}>February {y} sale</option>)}
          </select>
          {view === "review"
            ? <button className="btn-ghost" onClick={() => setView("table")}>See all bulls table</button>
            : <button className="btn-ghost" onClick={() => setView("review")}>Back to one-at-a-time</button>}
          <button className="btn-ghost" onClick={() => setStyleOpen((s) => !s)}>Brian&apos;s style guide</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <div className="h-2 min-w-48 flex-1 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full bg-green-500" style={{ width: `${bulls.length ? (counts.approved / bulls.length) * 100 : 0}%` }} />
        </div>
        <span><b>{counts.approved}</b> of {bulls.length} approved</span>
        {notDrafted > 0 && <span className="text-stone-500">{notDrafted} not drafted yet</span>}
      </div>

      {(styleOpen || (!style && corpus > 0)) && (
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
        <div className="card text-sm text-stone-600">No bulls found for the {year} sale. {catalogIds.size ? "" : `Looking for HPG bulls born ${win(year)[0]} to ${win(year)[1]}.`}</div>
      ) : view === "table" ? (
        <div className="card space-y-3 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <input className="input max-w-xs" placeholder="Search lot, tattoo, name, sire" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="flex flex-wrap gap-1 text-xs">
              {([["all", `All ${bulls.length}`], ["pending", `Not drafted ${notDrafted}`], ["drafted", `Pending ${counts.drafted}`], ["approved", `Approved ${counts.approved}`]] as const).map(([k, l]) =>
                <button key={k} className={`rounded-full border px-2.5 py-1 ${show === k ? "border-stone-900 bg-stone-900 text-white" : ""}`} onClick={() => setShow(k)}>{l}</button>)}
            </div>
            <div className="ml-auto flex gap-2">
              <button className="btn-ghost" disabled={!counts.approved} onClick={exportCsv}>Export approved (CSV)</button>
              <button className="btn" disabled={!!bulk || !style || !notDrafted} onClick={draftMissing}>{bulk ? `Drafting ${bulk.done}/${bulk.total}…` : `Draft all missing (${notDrafted})`}</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="grid-t">
              <thead><tr className="border-b text-left text-xs uppercase tracking-wide text-stone-500">
                <SortTh k="lot" sort={ds.sort} onSort={ds.toggle} className="p-2">{catalogIds.size ? "Lot" : "#"}</SortTh><SortTh k="tattoo" sort={ds.sort} onSort={ds.toggle} className="p-2">Tattoo</SortTh><SortTh k="name" sort={ds.sort} onSort={ds.toggle} className="p-2">Name</SortTh><SortTh k="sire" sort={ds.sort} onSort={ds.toggle} className="p-2">Sire</SortTh><th className="p-2">Description</th><SortTh k="status" sort={ds.sort} onSort={ds.toggle} className="p-2">Status</SortTh>
              </tr></thead>
              <tbody>
                {ds.sorted.map((b) => { const s = status(b.id); const f = descs.find((d) => d.animal_id === b.id && d.kind === "final"); return (
                  <tr key={b.id} onClick={() => openBull(b.id)} className="cursor-pointer border-b align-top hover:bg-stone-50">
                    <td className="p-2 font-semibold">{catalogIds.get(b.id) ?? bulls.indexOf(b) + 1}</td>
                    <td className="p-2">{b.tattoo}</td>
                    <td className="p-2">{b.name}</td>
                    <td className="p-2 text-stone-600">{b.sire_label}</td>
                    <td className="max-w-md p-2 text-stone-600"><span className="line-clamp-2">{f?.body ?? (s === "drafted" ? "3 drafts waiting for review" : "—")}</span></td>
                    <td className="p-2"><StatusPill s={s} /></td>
                  </tr>); })}
                {!shown.length && <tr><td colSpan={6} className="p-3 text-stone-500">No bulls here.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : cur ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <button className="btn-ghost" disabled={idx === 0} onClick={() => go(-1)}>← Previous</button>
            <span className="text-sm text-stone-500">Bull {idx + 1} of {bulls.length}</span>
            <button className="btn" disabled={idx >= bulls.length - 1} onClick={() => go(1)}>Next →</button>
          </div>
          <Review key={cur.id + year} bull={cur} lot={catalogIds.get(cur.id) ?? null} year={year} descs={descs.filter((d) => d.animal_id === cur.id)}
            canDraft={!!style} draft={draft} onChanged={reload} />
          <div className="flex items-center justify-between gap-2">
            <button className="btn-ghost" disabled={idx === 0} onClick={() => go(-1)}>← Previous</button>
            <span className="text-xs text-stone-400">Tip: the ← and → keys also move between bulls.</span>
            <button className="btn" disabled={idx >= bulls.length - 1} onClick={() => go(1)}>Next →</button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function StatusPill({ s }: { s: Status }) {
  return s === "approved" ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Approved</span>
    : s === "drafted" ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Pending</span>
    : <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">Not drafted</span>;
}

function Review({ bull, lot, year, descs, canDraft, draft, onChanged }: { bull: HA; lot: string | null; year: number; descs: Desc[]; canDraft: boolean; draft: (id: string, extra?: string) => Promise<{ facts: Facts }>; onChanged: () => void }) {
  const sb = supabase();
  const options = descs.filter((d) => d.kind === "ai_option").sort((a, b) => (a.option_no ?? 0) - (b.option_no ?? 0));
  const final = descs.find((d) => d.kind === "final") ?? null;
  const chosen = final ? (options.find((o) => o.option_no === final.option_no) ?? null) : null;
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [finalText, setFinalText] = useState(final?.body ?? "");
  const [notes, setNotes] = useState(""); const [notesSaved, setNotesSaved] = useState(true);
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [redo, setRedo] = useState(false);
  const [history, setHistory] = useState<{ sale_year: number; body: string; name: string | null; who: string }[]>([]);
  const auto = useRef(false);

  useEffect(() => { setTexts(Object.fromEntries(options.map((o) => [o.id, o.body]))); }, [options.map((o) => o.id + o.body).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFinalText(final?.body ?? ""); }, [final?.id, final?.body]);

  useEffect(() => {
    sb.from("description_notes").select("notes").eq("animal_id", bull.id).eq("sale_year", year).maybeSingle().then(({ data }: { data: { notes: string } | null }) => setNotes(data?.notes ?? ""));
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
  const saveNotes = async () => { await sb.from("description_notes").upsert({ animal_id: bull.id, sale_year: year, notes, updated_at: new Date().toISOString() }); setNotesSaved(true); };

  const run = useCallback(async () => {
    setBusy(true); setErr(null);
    try { if (!notesSaved) await saveNotes(); const j = await draft(bull.id, extra || undefined); setFacts(j.facts); setRedo(false); onChanged(); }
    catch (e) { setErr(String((e as Error).message)); }
    setBusy(false);
  }, [bull.id, extra, notesSaved, notes]); // eslint-disable-line react-hooks/exhaustive-deps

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
          <h2 className="text-xl font-bold">{lot ? `Lot ${lot} · ` : ""}{bull.tattoo} <span className="font-normal text-stone-600">{bull.name}</span></h2>
          <div className="flex items-center gap-3">
            {saved && <span className="text-sm font-semibold text-green-700">{saved} ✓</span>}
            <StatusPill s={final ? "approved" : options.length ? "drafted" : "pending"} />
            <Link className="text-sm underline" href={`/animals/${bull.id}`}>Full record</Link>
          </div>
        </div>
        <div className="text-sm text-stone-600">{bull.association} {bull.reg_no} · born {bull.birth_date} · sire {bull.sire_label ?? "—"} · dam {bull.dam_label ?? "—"}</div>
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
              <textarea className={`min-h-56 w-full flex-1 resize-y rounded-lg border p-2 text-sm leading-relaxed outline-none focus:ring-2 ${on ? "border-green-300 bg-white/70 focus:ring-green-200" : "border-transparent hover:border-stone-200 focus:border-stone-300 focus:ring-stone-100"}`}
                value={t} onChange={(e) => setTexts((s) => ({ ...s, [o.id]: e.target.value }))} onBlur={() => saveOption(o)} aria-label={`Option ${o.option_no}`} />
              {o.facts?.check?.length ? <div className="rounded bg-amber-50 p-2 text-xs text-amber-900">Double-check: {o.facts.check.join("; ")}</div> : null}
              <button className={on ? "inline-flex items-center justify-center rounded-lg border border-green-600 bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700" : "btn-ghost"} onClick={() => choose(o)}>
                {on ? "✓ Selected — click to unselect" : "Select this one"}</button>
            </div>); })}
        </div>
      )}

      {final && !chosen && (
        <div className="space-y-2 rounded-xl border-2 border-green-500 bg-green-50 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-green-800">Approved description (written by hand)</div>
          <textarea className="min-h-40 w-full rounded-lg border border-green-300 bg-white/70 p-2 text-sm leading-relaxed" value={finalText} onChange={(e) => setFinalText(e.target.value)} onBlur={() => finalText !== final.body && saveOwn()} />
        </div>
      )}

      {(options.length > 0 || final) && (
        <div className="card space-y-2">
          <button className="text-sm font-semibold underline" onClick={() => setRedo((r) => !r)}>{redo ? "Hide" : "Not quite right? Add notes and redraft all three"}</button>
          {redo && <>
            <label className="label">Brian&apos;s notes on this bull (looks, structure, feet, disposition, who he fits)</label>
            <textarea className="input min-h-20" placeholder="e.g. Big-topped, deep-sided, great feet, quiet. Heifer bull for commercial guys." value={notes} onChange={(e) => { setNotes(e.target.value); setNotesSaved(false); }} onBlur={saveNotes} />
            <p className="text-[11px] text-stone-400">Drafts only mention looks, structure and disposition when they&apos;re in these notes. Everything else comes from AAA data and HPG records.</p>
            <div className="flex flex-wrap items-center gap-2">
              <input className="input flex-1" placeholder="Direction for this round (e.g. shorter, lead with his dam)" value={extra} onChange={(e) => setExtra(e.target.value)} />
              <button className="btn" disabled={busy || !canDraft} onClick={run}>{busy ? "Writing three options…" : "Redraft 3 options"}</button>
            </div>
            <p className="text-[11px] text-stone-400">Redrafting replaces the three options. An approved description stays until you select a new one.</p>
            {err && <div className="text-sm text-red-700">{err}</div>}
          </>}
        </div>
      )}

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
