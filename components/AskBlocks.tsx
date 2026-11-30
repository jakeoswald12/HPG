"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, ChevronRight, FileText, Undo2, UserRound } from "lucide-react";
import { HBars } from "@/components/viz/More";
import { LineChart } from "@/components/viz/LineChart";
import { SERIES } from "@/components/viz/core";
import { money } from "@/lib/format";
import { useSortable, SortTh } from "@/components/Sortable";

export type Card = { kind: string; href: string; title: string; subtitle?: string };
export type Block =
  | { type: "table"; title: string; columns: { key: string; label: string; align?: "left" | "right"; format?: "money" | "number" | "text" }[]; rows: Record<string, string | number | null>[] }
  | { type: "chart"; title: string; kind: "bar" | "line"; unit?: "money" | "number"; series: { label: string; points: { x: string; y: number }[] }[] };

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
