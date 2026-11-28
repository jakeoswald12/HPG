"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { loadHerd, type HA } from "@/lib/analytics";

type Desc = { id: string; animal_id: string | null; sale_year: number; lot_number: string | null; kind: "catalog" | "ai_option" | "final"; option_no: number | null; angle: string | null; body: string; facts: { check?: string[] } | null; created_at: string };
type Facts = Record<string, unknown> & { breed_standing_highlights?: string[]; brian_on_the_sire?: string | null };

const nextSale = () => { const d = new Date(); return d.getMonth() >= 2 ? d.getFullYear() + 1 : d.getFullYear(); };
const win = (s: number): [string, string] => [`${s - 2}-08-01`, `${s - 1}-07-31`];
const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export default function Descriptions() {
  const [year, setYear] = useState(nextSale());
  const [herd, setHerd] = useState<HA[] | null>(null);
  const [catalogIds, setCatalogIds] = useState<Map<string, string>>(new Map());
  const [descs, setDescs] = useState<Desc[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | "todo" | "drafted" | "final">("all");
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [style, setStyle] = useState<{ guide: string; stats: { median: number; n: number } | null; created_at: string } | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [busyStyle, setBusyStyle] = useState(false);
  const [corpus, setCorpus] = useState(0);

  useEffect(() => { loadHerd().then(setHerd); }, []);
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

  // the sale group: the published sale book if there is one, otherwise HPG bulls born in the sale window
  const bulls = useMemo(() => {
    if (!herd) return [];
    const [a, b] = win(year);
    const inBook = catalogIds.size > 0;
    return herd.filter((x) => x.sex === "bull" && (inBook ? catalogIds.has(x.id) : (x.birth_date ?? "") >= a && (x.birth_date ?? "") <= b && x.herd))
      .sort((x, y) => inBook ? Number(catalogIds.get(x.id)) - Number(catalogIds.get(y.id)) : (x.tattoo ?? "").localeCompare(y.tattoo ?? ""));
  }, [herd, year, catalogIds]);
  const status = (id: string) => descs.some((d) => d.animal_id === id && d.kind === "final") ? "final" : descs.some((d) => d.animal_id === id && d.kind === "ai_option") ? "drafted" : "todo";
  const shown = bulls.filter((b) => (show === "all" || status(b.id) === show) && (!q || [b.name, b.tattoo, b.reg_no, b.sire_label].some((s) => (s ?? "").toLowerCase().includes(q.toLowerCase()))));
  const counts = { final: bulls.filter((b) => status(b.id) === "final").length, drafted: bulls.filter((b) => status(b.id) === "drafted").length };

  const draft = async (id: string, extra?: string) => {
    const r = await fetch("/api/descriptions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "draft", animal_id: id, sale_year: year, extra }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Drafting failed");
    return j;
  };
  const draftMissing = async () => {
    const todo = bulls.filter((b) => status(b.id) === "todo");
    setBulk({ done: 0, total: todo.length });
    for (let i = 0; i < todo.length; i++) { try { await draft(todo[i].id); } catch { /* keep going */ } setBulk({ done: i + 1, total: todo.length }); }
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
    const j = await r.json(); setBusyStyle(false);
    if (!r.ok) alert(j.error ?? "Could not build the style guide"); else { setStyleOpen(true); reload(); }
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">Bull descriptions</h1>
          <p className="text-sm text-neutral-500">Three drafts per bull in Brian&apos;s own voice, learned from {corpus.toLocaleString()} descriptions he wrote for past sale books. Pick one, polish it, save it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-44" value={year} onChange={(e) => { setYear(+e.target.value); setSel(null); }}>
            {Array.from({ length: 6 }, (_, i) => nextSale() - i).map((y) => <option key={y} value={y}>February {y} sale</option>)}
          </select>
          <button className="btn-ghost" onClick={() => setStyleOpen((s) => !s)}>Brian&apos;s style guide</button>
          <button className="btn-ghost" disabled={!counts.final} onClick={exportCsv}>Export finals (CSV)</button>
          <button className="btn" disabled={!!bulk || !style} onClick={draftMissing} title={style ? "" : "Build the style guide first"}>
            {bulk ? `Drafting ${bulk.done}/${bulk.total}…` : `Draft all missing (${bulls.length - counts.final - counts.drafted})`}</button>
        </div>
      </div>

      {(styleOpen || !style) && (
        <div className="card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="h2">How Brian writes</h2>
            <button className="btn-ghost" disabled={busyStyle || corpus < 10} onClick={rebuildStyle}>{busyStyle ? "Reading his past descriptions…" : style ? "Rebuild from all past descriptions" : "Build style guide"}</button>
          </div>
          {style ? <>
            <div className="text-xs text-neutral-500">Built {new Date(style.created_at).toLocaleDateString()} from {style.stats?.n ?? "—"} descriptions · typical length {style.stats?.median ?? "—"} words. Every draft follows this guide plus real examples of his writing.</div>
            <div className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-sm">{style.guide}</div>
          </> : <p className="text-sm text-neutral-600">The style guide is built once from every description Brian has written for past sale books, then every draft is written to it. Build it before drafting.</p>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <div className="card space-y-2 p-3">
          <input className="input" placeholder="Search tattoo, name, sire" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap gap-1 text-xs">
            {([["all", `All ${bulls.length}`], ["todo", `To do ${bulls.length - counts.final - counts.drafted}`], ["drafted", `Drafted ${counts.drafted}`], ["final", `Final ${counts.final}`]] as const).map(([k, l]) =>
              <button key={k} className={`rounded-full border px-2.5 py-1 ${show === k ? "border-neutral-900 bg-neutral-900 text-white" : ""}`} onClick={() => setShow(k)}>{l}</button>)}
          </div>
          {!herd ? <div className="p-3 text-sm">Loading bulls…</div> : (
            <div className="max-h-[70vh] divide-y overflow-auto">
              {shown.map((b) => { const s = status(b.id); return (
                <button key={b.id} onClick={() => setSel(b.id)} className={`flex w-full items-center gap-2 px-2 py-2 text-left text-sm ${sel === b.id ? "bg-neutral-100" : "hover:bg-neutral-50"}`}>
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s === "final" ? "bg-green-600" : s === "drafted" ? "bg-amber-500" : "bg-neutral-300"}`} />
                  <span className="min-w-0 flex-1"><span className="font-semibold">{catalogIds.get(b.id) ? `Lot ${catalogIds.get(b.id)} · ` : ""}{b.tattoo}</span> <span className="text-neutral-600">{b.name}</span>
                    <span className="block truncate text-xs text-neutral-400">{b.sire_label}</span></span>
                </button>); })}
              {!shown.length && <div className="p-3 text-sm text-neutral-500">No bulls here.</div>}
            </div>
          )}
          <p className="text-[11px] text-neutral-400">{catalogIds.size ? "Bulls in this year's sale book." : `No sale book yet for ${year}; showing HPG bulls born ${win(year)[0]} to ${win(year)[1]}.`}</p>
        </div>
        {sel && (bulls.find((b) => b.id === sel) ?? herd?.find((h) => h.id === sel)) ? <Editor key={sel + year} bull={(bulls.find((b) => b.id === sel) ?? herd?.find((h) => h.id === sel)) as HA} year={year} descs={descs.filter((d) => d.animal_id === sel)} draft={draft} onSaved={reload} /> :
          <div className="card flex items-center justify-center text-neutral-500">Pick a bull on the left.</div>}
      </div>
    </div>
  );
}

function Editor({ bull, year, descs, draft, onSaved }: { bull: HA; year: number; descs: Desc[]; draft: (id: string, extra?: string) => Promise<{ facts: Facts }>; onSaved: () => void }) {
  const sb = supabase();
  const options = descs.filter((d) => d.kind === "ai_option").sort((a, b) => (a.option_no ?? 0) - (b.option_no ?? 0));
  const final = descs.find((d) => d.kind === "final");
  const [notes, setNotes] = useState(""); const [notesSaved, setNotesSaved] = useState(true);
  const [extra, setExtra] = useState("");
  const [text, setText] = useState(final?.body ?? "");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [history, setHistory] = useState<{ sale_year: number; body: string; name: string | null; who: string }[]>([]);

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

  const saveNotes = async () => {
    await sb.from("description_notes").upsert({ animal_id: bull.id, sale_year: year, notes, updated_at: new Date().toISOString() });
    setNotesSaved(true);
  };
  const run = async () => {
    setBusy(true); setErr(null);
    try { if (!notesSaved) await saveNotes(); const j = await draft(bull.id, extra || undefined); setFacts(j.facts); onSaved(); } catch (e) { setErr(String((e as Error).message)); }
    setBusy(false);
  };
  const saveFinal = async () => {
    const { data: me } = await sb.auth.getUser();
    if (final) await sb.from("bull_descriptions").update({ body: text, updated_at: new Date().toISOString() }).eq("id", final.id);
    else await sb.from("bull_descriptions").insert({ animal_id: bull.id, sale_year: year, kind: "final", body: text, source: "brian", created_by: me.user?.email });
    onSaved();
  };

  return (
    <div className="space-y-4">
      <div className="card space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold">{bull.tattoo} <span className="font-normal text-neutral-600">{bull.name}</span></h2>
          <Link className="text-sm underline" href={`/animals/${bull.id}`}>Full record</Link>
        </div>
        <div className="text-sm text-neutral-600">{bull.association} {bull.reg_no} · born {bull.birth_date} · sire {bull.sire_label ?? "—"} · dam {bull.dam_label ?? "—"}</div>
        {facts?.breed_standing_highlights?.length ? <div className="text-xs text-neutral-500">Breed standing the drafts may cite: {facts.breed_standing_highlights.join(" · ")}</div> : null}
      </div>

      <div className="card space-y-2">
        <label className="label">Brian&apos;s notes on this bull (phenotype, disposition, feet, who he fits)</label>
        <textarea className="input min-h-20" placeholder="e.g. Big-topped, deep-sided, great feet, quiet. Heifer bull for commercial guys." value={notes} onChange={(e) => { setNotes(e.target.value); setNotesSaved(false); }} onBlur={saveNotes} />
        <p className="text-[11px] text-neutral-400">The drafts only mention looks, structure and disposition when they&apos;re in these notes. Everything else comes from AAA data and HPG records.</p>
        <div className="flex flex-wrap items-center gap-2">
          <input className="input flex-1" placeholder="Optional direction for this round (e.g. shorter, mention his dam's production)" value={extra} onChange={(e) => setExtra(e.target.value)} />
          <button className="btn" disabled={busy} onClick={run}>{busy ? "Writing three options…" : options.length ? "Redraft 3 options" : "Draft 3 options"}</button>
        </div>
        {err && <div className="text-sm text-red-700">{err}</div>}
      </div>

      {options.length > 0 && (
        <div className="grid gap-3 xl:grid-cols-3">
          {options.map((o) => (
            <div key={o.id} className="card flex flex-col gap-2">
              <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Option {o.option_no} · {o.angle}</span><span className="text-xs text-neutral-400">{words(o.body)} words</span></div>
              <p className="flex-1 whitespace-pre-wrap text-sm leading-relaxed">{o.body}</p>
              {o.facts?.check?.length ? <div className="rounded bg-amber-50 p-2 text-xs text-amber-900">Double-check: {o.facts.check.join("; ")}</div> : null}
              <button className="btn-ghost" onClick={() => setText(o.body)}>Use this one</button>
            </div>
          ))}
        </div>
      )}

      <div className="card space-y-2">
        <div className="flex items-center justify-between"><label className="label">Final description for the {year} sale book</label><span className="text-xs text-neutral-400">{words(text)} words{final ? " · saved" : ""}</span></div>
        <textarea className="input min-h-40 text-sm leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} placeholder="Pick an option above, then edit it here." />
        <div className="flex justify-end gap-2"><button className="btn" disabled={!text.trim()} onClick={saveFinal}>{final ? "Update final" : "Save as final"}</button></div>
      </div>

      {history.length > 0 && (
        <div className="card space-y-3">
          <h3 className="font-semibold">What Brian has written before</h3>
          {history.map((h, i) => <div key={i} className="border-l-2 border-neutral-200 pl-3 text-sm"><div className="text-xs font-semibold text-neutral-500">{h.who} · {h.sale_year} sale book{h.name ? ` · ${h.name}` : ""}</div><p className="whitespace-pre-wrap">{h.body}</p></div>)}
        </div>
      )}
    </div>
  );
}
