"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, FileText, Undo2, UserRound, X } from "lucide-react";
import { HBars } from "@/components/viz/More";
import { LineChart } from "@/components/viz/LineChart";
import { SERIES } from "@/components/viz/core";
import { money } from "@/lib/format";
import { useSortable, SortTh } from "@/components/Sortable";

export type Card = { kind: string; href: string; title: string; subtitle?: string };
export type Block =
  | { type: "table"; title: string; columns: { key: string; label: string; align?: "left" | "right"; format?: "money" | "number" | "text" }[]; rows: Record<string, string | number | null>[] }
  | { type: "chart"; title: string; kind: "bar" | "line"; unit?: "money" | "number"; series: { label: string; points: { x: string; y: number }[] }[] }
  | ChoicesBlockT
  | RecordsBlockT;

export type RecordsBlockT = { type: "records"; batch_id: string; title: string; rows: { id: string; type: string; cells: [string, string][]; guessed: string[]; warn?: string }[]; highlight: Record<string, string[]>; problems: string[]; approved?: boolean };
export type ChoicesBlockT = { type: "choices"; question: string; options: { label: string; detail?: string; reply: string; href?: string }[] };

/** When Brian approves or throws out records by voice, the card on screen catches up. */
export function announceRecords(updates: { batch_id: string; state: "approved" | "discarded" }[] | undefined) {
  (updates ?? []).forEach((u) => window.dispatchEvent(new CustomEvent("hpg-records", { detail: u })));
}

/* More than one record could be the one he meant: tap one (or just say which). */
export function ChoicesCard({ b, onPick }: { b: ChoicesBlockT; onPick: (reply: string, label: string) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="border-b border-stone-100 px-4 py-3 text-[15px] font-semibold">{b.question}</div>
      <div className="divide-y divide-stone-100">
        {b.options.map((o, i) => (
          <div key={i} className={`flex items-center gap-2 px-2 ${picked !== null && picked !== i ? "opacity-40" : ""}`}>
            <button type="button" disabled={picked !== null} onClick={() => { setPicked(i); onPick(o.reply, o.label); }}
              className={`flex min-h-14 flex-1 flex-col items-start justify-center rounded-lg px-2 py-2 text-left ${picked === i ? "bg-brand-50 ring-1 ring-brand-300" : "hover:bg-stone-50"}`}>
              <span className="text-[16px] font-medium">{o.label}</span>
              {o.detail && <span className="text-sm text-stone-500">{o.detail}</span>}
            </button>
            {o.href && <Link href={o.href} className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700" aria-label="Open record"><ChevronRight className="h-5 w-5" /></Link>}
          </div>
        ))}
      </div>
    </div>
  );
}

const fmtVal = (v: string | number | null, f?: string) =>
  v == null || v === "" ? "—" : f === "money" ? money(Number(v)) : f === "number" && typeof v === "number" ? v.toLocaleString() : String(v);

const asSortable = (v: unknown) => { if (typeof v === "string" && /^-?[\d,.$]+$/.test(v.trim()) && v.trim() !== "") { const n = Number(v.replace(/[$,]/g, "")); return Number.isFinite(n) ? n : v; } return v; };

export function AskTable({ b }: { b: Extract<Block, { type: "table" }> }) {
  const router = useRouter();
  const ts = useSortable(b.rows, Object.fromEntries(b.columns.map((c) => [c.key, (r: Record<string, string | number | null>) => asSortable(r[c.key])])));
  const href = (r: Record<string, string | number | null>) => r.person_id ? `/people/${r.person_id}` : r.animal_id ? `/animals/${r.animal_id}` : r.id && String(r.id).length > 30 ? `/animals/${r.id}` : null;
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="border-b border-stone-100 px-4 py-3 text-[15px] font-semibold">{b.title}</div>
      <div className="max-h-[60vh] overflow-auto">
        <table className="grid-t">
          <thead className="sticky top-0 bg-white"><tr>{b.columns.map((c) => <SortTh key={c.key} k={c.key} sort={ts.sort} onSort={ts.toggle} right={c.align === "right" || c.format === "money" || c.format === "number"}>{c.label}</SortTh>)}</tr></thead>
          <tbody>
            {ts.sorted.map((r, i) => { const h = href(r); return (
              <tr key={i} onClick={h ? () => router.push(h) : undefined} className={h ? "cursor-pointer" : ""}>
                {b.columns.map((c, j) => (
                  <td key={c.key} className={`${c.align === "right" || c.format === "money" || c.format === "number" ? "text-right tabular-nums" : ""} ${j === 0 && h ? "font-medium text-brand-700" : ""}`}>{fmtVal(r[c.key], c.format)}</td>
                ))}
              </tr>); })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AskChart({ b }: { b: Extract<Block, { type: "chart" }> }) {
  const f = (v: number) => (b.unit === "money" ? money(v) : v.toLocaleString(undefined, { maximumFractionDigits: 1 }));
  const numericX = b.series.every((s) => s.points.every((p) => /^-?\d+(\.\d+)?$/.test(p.x)));
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="mb-3 text-[15px] font-semibold">{b.title}</div>
      {b.kind === "line" && numericX ? (
        <LineChart height={240} yFmt={f} xFmt={(v) => String(Math.round(v))}
          series={b.series.map((s, i) => ({ key: s.label, label: s.label, color: SERIES[i % SERIES.length], fmt: f, points: s.points.map((p) => ({ x: Number(p.x), y: p.y })) }))} />
      ) : (
        <div className="space-y-4">
          {b.series.map((s, i) => (
            <div key={s.label}>
              {b.series.length > 1 && <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-stone-500">{s.label}</div>}
              <HBars fmt={f} color={SERIES[i % SERIES.length]} items={s.points.map((p) => ({ key: p.x, label: p.x, value: p.y }))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AskCards({ cards }: { cards: Card[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {cards.map((c) => (
        <Link key={c.href} href={c.href} className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm transition hover:border-brand-600/40 hover:shadow-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            {c.kind === "person" ? <UserRound className="h-5 w-5" /> : c.kind === "lot" ? <span className="text-sm font-bold">HP</span> : <FileText className="h-5 w-5" />}
          </span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{c.title}</span>{c.subtitle && <span className="block truncate text-sm text-stone-500">{c.subtitle}</span>}</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" />
        </Link>
      ))}
    </div>
  );
}

/* What the Voice assistant changed, one card per change, each with Undo.
   Undo goes through /api/assistant/undo, which puts the record back the way it was. */
export type Change = { id: string; summary: string; kind: string };

export function ChangeCards({ changes }: { changes: Change[] }) {
  return <div className="space-y-2">{changes.map((c, i) => <ChangeCard key={`${c.id}-${i}`} c={c} />)}</div>;
}

function ChangeCard({ c }: { c: Change }) {
  const [state, setState] = useState<"done" | "undoing" | "undone">(c.kind === "undo" ? "undone" : "done");
  const [err, setErr] = useState<string | null>(null);
  async function undo() {
    setState("undoing"); setErr(null);
    try {
      const r = await fetch("/api/assistant/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Couldn't undo that.");
      setState("undone");
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setState("done"); }
  }
  const undone = state === "undone";
  return (
    <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${undone ? "border-stone-200 bg-stone-50 text-stone-500" : "border-emerald-200 bg-emerald-50/70 text-emerald-900"}`}>
      {undone ? <Undo2 className="h-5 w-5 shrink-0" /> : <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />}
      <div className="min-w-0 flex-1">
        <p className={`text-[15px] ${undone && c.kind !== "undo" ? "line-through" : ""}`}>{c.summary}</p>
        {undone && c.kind !== "undo" && <p className="text-xs">Undone</p>}
        {err && <p className="text-xs text-red-700">{err}</p>}
      </div>
      {!undone && (
        <button type="button" onClick={undo} disabled={state === "undoing"}
          className="shrink-0 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-60">
          {state === "undoing" ? "Undoing…" : "Undo"}
        </button>
      )}
    </div>
  );
}

/* What Voice heard, as a table to approve before it goes in the breeding/calving book.
   Cells the app filled in itself (the bull in that pasture, today's date, the due date…) are highlighted. */
export function RecordsCard({ b }: { b: RecordsBlockT }) {
  const [state, setState] = useState<"pending" | "busy" | "approved" | "discarded" | "undone">(b.approved ? "approved" : "pending");
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ batch_id: string; state: "approved" | "discarded" }>).detail; if (d.batch_id === b.batch_id) setState(d.state); };
    window.addEventListener("hpg-records", on);
    return () => window.removeEventListener("hpg-records", on);
  }, [b.batch_id]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const cols = [...new Set(b.rows.flatMap((r) => r.cells.map(([k]) => k)))];
  const live = b.rows.filter((r) => !removed.has(r.id));
  async function act(action: "approve" | "discard" | "undo") {
    setState("busy"); setErr(null);
    try {
      const r = await fetch("/api/records/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ batch_id: b.batch_id, action, remove: [...removed] }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "That didn't save.");
      setState(action === "approve" ? "approved" : action === "discard" ? "discarded" : "undone");
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setState(action === "undo" ? "approved" : "pending"); }
  }
  const guessedCols = (r: RecordsBlockT["rows"][number]) => new Set(r.guessed.flatMap((g) => b.highlight[g] ?? [g]));
  const done = state === "approved", gone = state === "discarded" || state === "undone";
  const anyGuess = b.rows.some((r) => r.guessed.length);
  return (
    <div className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${done ? "border-emerald-300" : gone ? "border-stone-200 opacity-60" : "border-amber-300"}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${done ? "border-emerald-100 bg-emerald-50/70" : gone ? "border-stone-100" : "border-amber-100 bg-amber-50/60"}`}>
        <div className="text-[15px] font-semibold">{done ? `Saved: ${b.title.replace(/ to approve$/, "")}` : gone ? (state === "undone" ? "Undone" : "Thrown out") : b.title}</div>
        {!done && !gone && anyGuess && <div className="flex items-center gap-1.5 text-xs text-amber-900"><span className="inline-block h-3 w-3 rounded-sm bg-amber-200" /> Filled in by the app: check these</div>}
      </div>
      <div className="max-h-[60vh] overflow-auto">
        <table className="grid-t">
          <thead className="sticky top-0 bg-white"><tr>{cols.map((c) => <th key={c}>{c}</th>)}{state === "pending" && <th className="w-8" />}</tr></thead>
          <tbody>
            {b.rows.map((r) => {
              const g = guessedCols(r); const off = removed.has(r.id);
              const cell = new Map(r.cells);
              return (<Fragment key={r.id}>
                <tr className={off ? "opacity-40 line-through" : ""}>
                  {cols.map((c) => <td key={c} className={`whitespace-nowrap ${g.has(c) && !done && !gone ? "bg-amber-100 font-medium text-amber-950" : ""}`}>{cell.get(c) ?? ""}</td>)}
                  {state === "pending" && <td><button type="button" aria-label="Leave this one out" title="Leave this one out" className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                    onClick={() => setRemoved((cur) => { const n = new Set(cur); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}><X className="h-4 w-4" /></button></td>}
                </tr>
                {(r.warn || (r.guessed.length > 0 && !done && !gone)) && !off && <tr className="!border-t-0"><td colSpan={cols.length + 1} className="!pt-0 text-xs text-amber-900">
                  {r.warn && <span className="mr-3 inline-flex items-start gap-1"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{r.warn}</span>}
                </td></tr>}
              </Fragment>);
            })}
          </tbody>
        </table>
      </div>
      {b.problems.length > 0 && <div className="space-y-1 border-t border-stone-100 px-4 py-2 text-sm text-brand-700">{b.problems.map((p, i) => <p key={i}>Not logged: {p}</p>)}</div>}
      <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 px-4 py-3">
        {(state === "pending" || state === "busy") && <>
          <button type="button" disabled={state === "busy" || !live.length} onClick={() => act("approve")} className="btn min-h-12 flex-1 bg-brand-600 text-base hover:bg-brand-700 sm:flex-none sm:px-8">
            {state === "busy" ? "Saving…" : `Approve${live.length > 1 ? ` all ${live.length}` : ""}`}
          </button>
          <button type="button" disabled={state === "busy"} onClick={() => act("discard")} className="btn-ghost min-h-12">Throw out</button>
        </>}
        {done && <><span className="flex items-center gap-1.5 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4" /> In the book.</span>
          <button type="button" onClick={() => act("undo")} className="ml-auto rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-medium text-emerald-900 hover:bg-emerald-50">Undo</button></>}
        {err && <p className="w-full text-sm text-brand-700">{err}</p>}
      </div>
    </div>
  );
}
