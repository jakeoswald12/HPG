"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { aaaCheck, aaaDownload, aaaMarkSent, approveBatch, type AaaCheck, type Repro } from "@/lib/breeding";
import { day, seasonLabel, weekOf, addDays, todayISO, daysBetween } from "@/lib/repro";

/* Pieces shared by the Breeding and Calves tabs. */

export function SeasonPicker({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <select className="input w-auto min-h-10 py-1.5 text-[15px] font-semibold" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Season">
      {options.map((o) => <option key={o} value={o}>{seasonLabel(o)}</option>)}
    </select>
  );
}

export function Stat({ label, value, sub, on, onClick, tone }: { label: string; value: ReactNode; sub?: ReactNode; on?: boolean; onClick?: () => void; tone?: "warn" | "good" }) {
  const C = onClick ? "button" : "div";
  return (
    <C type={onClick ? "button" : undefined} onClick={onClick} className={`rounded-xl border bg-white px-4 py-3 text-left shadow-sm transition ${on ? "border-stone-800 ring-1 ring-stone-800" : "border-stone-200"} ${onClick ? "hover:border-stone-400" : ""}`}>
      <div className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</div>
      <div className={`mt-0.5 text-2xl font-bold tabular-nums ${tone === "warn" ? "text-brand-700" : tone === "good" ? "text-emerald-700" : "text-stone-900"}`}>{value}</div>
      {sub && <div className="text-xs text-stone-500">{sub}</div>}
    </C>
  );
}

export function Card({ title, right, children, className = "" }: { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="h2">{title}</h2>{right}</div>
      {children}
    </section>
  );
}

/** Records Voice logged that Brian hasn't approved yet. */
export function PendingBanner({ data, tables, label }: { data: Repro; tables: ("events" | "calvings" | "weanings")[]; label: (batch: string) => string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const rows = [
    ...(tables.includes("events") ? data.events : []), ...(tables.includes("calvings") ? data.calvings : []), ...(tables.includes("weanings") ? data.weanings : []),
  ].filter((r) => r.status === "pending" && r.batch_id);
  if (!rows.length) return null;
  const batches = [...new Set(rows.map((r) => r.batch_id!))];
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3">
      <div className="flex items-center gap-2 font-semibold text-amber-950"><AlertTriangle className="h-4 w-4" />{rows.length} record{rows.length === 1 ? "" : "s"} from Voice waiting for an OK</div>
      <div className="mt-2 space-y-2">
        {batches.map((b) => {
          const n = rows.filter((r) => r.batch_id === b).length;
          const said = rows.find((r) => r.batch_id === b)?.said;
          return (
            <div key={b} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/80 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1"><b>{label(b)}</b> · {n} record{n === 1 ? "" : "s"}{said && <span className="block truncate text-xs text-stone-500" title={said}>&ldquo;{said}&rdquo;</span>}</span>
              <button className="btn min-h-9 bg-brand-600 px-3 text-sm hover:bg-brand-700" disabled={!!busy} onClick={async () => { setBusy(b); setErr(null); try { await approveBatch(b, "approve"); } catch (e) { setErr(String(e)); } setBusy(null); }}>{busy === b ? "Saving…" : "Approve"}</button>
              <button className="btn-ghost min-h-9 px-3 text-sm" disabled={!!busy} onClick={async () => { setBusy(b); try { await approveBatch(b, "discard"); } catch (e) { setErr(String(e)); } setBusy(null); }}>Throw out</button>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-amber-900">Pending records show in the book below with a dashed outline. They don&apos;t count until approved.</p>
      {err && <p className="text-sm text-brand-700">{err}</p>}
    </div>
  );
}

/** Weekly bars: how many are due each week of the season (and how many of those have calved). */
export function WeekBars({ items, from, to, picked, onPick, labelDone = "Calved", labelOpen = "Due" }: {
  items: { due: string; done?: boolean }[]; from: string; to: string; picked: string | null; onPick: (wk: string | null) => void; labelDone?: string; labelOpen?: string;
}) {
  const dues = items.map((i) => i.due).sort();
  const start = weekOf(dues[0] && dues[0] < from ? dues[0] : dues[0] ?? from), end = weekOf(dues[dues.length - 1] && dues[dues.length - 1] > to ? dues[dues.length - 1] : dues[dues.length - 1] ?? to);
  const weeks: string[] = [];
  for (let w = start; w <= end && weeks.length < 40; w = addDays(w, 7)) weeks.push(w);
  const count = (w: string, done: boolean) => items.filter((i) => weekOf(i.due) === w && !!i.done === done).length;
  const max = Math.max(1, ...weeks.map((w) => count(w, true) + count(w, false)));
  const thisWeek = weekOf(todayISO());
  if (!items.length) return <p className="text-sm text-stone-500">No due dates yet. They show up here as breedings are logged.</p>;
  // Middle 80% of due dates = how tight the season is.
  const p10 = dues[Math.floor(dues.length * 0.1)], p90 = dues[Math.min(dues.length - 1, Math.floor(dues.length * 0.9))];
  return (
    <div>
      <div className="flex h-40 items-end gap-[3px]">
        {weeks.map((w) => {
          const d = count(w, true), o = count(w, false);
          return (
            <button key={w} type="button" onClick={() => onPick(picked === w ? null : w)} title={`Week of ${day(w)}: ${o} ${labelOpen.toLowerCase()}${d ? `, ${d} ${labelDone.toLowerCase()}` : ""}`}
              className={`group flex h-full min-w-0 max-w-14 flex-1 flex-col justify-end rounded-t ${picked === w ? "bg-stone-100" : ""}`}>
              {o + d > 0 && <span className="mb-0.5 text-center text-[10px] tabular-nums text-stone-500">{o + d}</span>}
              {o > 0 && <span className={`w-full ${d ? "" : "rounded-t"} ${w === thisWeek ? "bg-brand-700" : "bg-brand-600/80 group-hover:bg-brand-600"}`} style={{ height: `${(o / max) * 100}%` }} />}
              {d > 0 && <span className={`w-full bg-stone-300 ${o ? "" : "rounded-t"}`} style={{ height: `${(d / max) * 100}%` }} />}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex gap-[3px] border-t border-stone-200 pt-1">
        {weeks.map((w, i) => <span key={w} className={`min-w-0 max-w-14 flex-1 text-center text-[10px] ${w === thisWeek ? "font-bold text-brand-700" : "text-stone-400"}`}>{i % 2 === 0 || weeks.length < 14 ? day(w).replace(/, \d{4}/, "") : ""}</span>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-brand-600/80" />{labelOpen}</span>
        {items.some((i) => i.done) && <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-stone-300" />{labelDone}</span>}
        {dues.length >= 5 && <span>Most ({Math.round(dues.length * 0.8)} of {dues.length}) due within {daysBetween(p10, p90) + 1} days: {day(p10)} to {day(p90)}</span>}
        {picked && <button className="font-medium text-stone-700 underline" onClick={() => onPick(null)}>Show all weeks</button>}
      </div>
    </div>
  );
}

/** "Ready for AAA": what's not sent yet, what AAA will reject, the file, then "I uploaded it". */
export function AaaPanel({ kind, season, data }: { kind: "breeding" | "calving_weaning"; season: string; data: Repro }) {
  const [check, setCheck] = useState<AaaCheck | null>(null);
  const [busy, setBusy] = useState<"check" | "file" | "sent" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const subs = data.submissions.filter((s) => s.kind === kind && s.label === season);
  const waiting = subs.find((s) => !s.sent_at);
  const tpl = data.templates.find((t) => t.kind === (kind === "breeding" ? "breeding_dams" : "calving_weaning")) ?? data.templates.find((t) => t.kind === kind);
  const name = kind === "breeding" ? "br_1118799.xlsx" : "bw_1118799.xlsx";
  const page = kind === "breeding" ? "https://www.angusonline.org/performance/breedingdataexcel" : "https://www.angusonline.org/Performance/CalvingAndWeaning/Index";
  async function run<T>(what: "check" | "file" | "sent", f: () => Promise<T>) { setBusy(what); setErr(null); try { return await f(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); } }
  const bad = check?.problems.filter((p) => !/Fine to send now/.test(p.issue)) ?? [];
  return (
    <Card title={<span className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-emerald-700" />Send to AAA</span>}
      right={<label className="flex items-center gap-2 text-xs text-stone-500"><input type="checkbox" checked={all} onChange={(e) => { setAll(e.target.checked); setCheck(null); }} /> Include records already sent</label>}>
      <ol className="space-y-3 text-[15px]">
        <li className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">1.</span>
          <button className="btn-ghost min-h-10" disabled={!!busy} onClick={() => run("check", async () => setCheck(await aaaCheck(kind, season, all)))}>{busy === "check" ? "Checking…" : "Check what's ready"}</button>
          {check && <span className="text-sm">{check.rows ? <>{check.rows} {kind === "breeding" ? "cow" : "calf"} row{check.rows === 1 ? "" : "s"} ready{bad.length ? <span className="text-brand-700"> · {bad.length} thing{bad.length === 1 ? "" : "s"} to fix first</span> : <span className="text-emerald-700"> · nothing AAA will reject</span>}</> : "Nothing new to send for this season."}</span>}
        </li>
        {check && check.problems.length > 0 && (
          <li className="ml-5 max-h-64 overflow-auto rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm">
            {check.problems.map((p, i) => (
              <div key={i} className="flex gap-2 py-0.5"><AlertTriangle className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${/Fine to send/.test(p.issue) ? "text-stone-400" : "text-amber-600"}`} />
                <span><b>{p.who}</b>: {p.issue}{p.href && <> <Link className="underline" href={p.href}>Open</Link></>}{p.fix && <span className="text-stone-500"> ({p.fix})</span>}</span></div>
            ))}
          </li>
        )}
        <li className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">2.</span>
          <button className="btn min-h-10" disabled={!!busy || !check?.rows} onClick={() => run("file", async () => { await aaaDownload(kind, season, all); })}>
            <Download className="h-4 w-4" />{busy === "file" ? "Making the file…" : `Download ${name}`}
          </button>
          <span className="text-xs text-stone-500">Filled into AAA&apos;s own spreadsheet{tpl ? ` (saved from AAA Login ${day(new Date(tpl.fetched_at).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }), true)})` : ""}. Keep the file name as is.</span>
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">3.</span>
          <span>Upload it at <a className="underline" href={page} target="_blank" rel="noreferrer">AAA Login → Submit Data → Spreadsheet → {kind === "breeding" ? "Breeding" : "Calving and Weaning"}</a> (the yellow &ldquo;upload a completed file&rdquo; bar), then review and check out in the AAA cart.</span>
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">4.</span>
          {waiting ? <>
            <button className="btn min-h-10 bg-emerald-700 hover:bg-emerald-800" disabled={!!busy} onClick={() => run("sent", () => aaaMarkSent(kind, waiting.id))}><Upload className="h-4 w-4" />{busy === "sent" ? "Saving…" : "I uploaded it: mark as sent"}</button>
            <span className="text-xs text-stone-500">{waiting.row_count} rows in the file made {day(waiting.created_at.slice(0, 10))}. Marked records won&apos;t go in the next file.</span>
          </> : <span className="text-sm text-stone-500">After uploading, mark it sent so nothing goes to AAA twice.</span>}
        </li>
      </ol>
      {err && <p className="mt-2 text-sm text-brand-700">{err}</p>}
      {subs.some((s) => s.sent_at) && <div className="mt-3 border-t pt-2 text-xs text-stone-500">{subs.filter((s) => s.sent_at).map((s) => <div key={s.id} className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />Sent {day(new Date(s.sent_at!).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }), true)}: {s.row_count} rows ({s.filename})</div>)}</div>}
    </Card>
  );
}

/** Small pill. */
export function Pill({ children, tone = "stone", title }: { children: ReactNode; tone?: "stone" | "green" | "red" | "amber" | "blue" | "dark"; title?: string }) {
  const c = { stone: "bg-stone-100 text-stone-700", green: "bg-emerald-50 text-emerald-800 ring-emerald-200", red: "bg-brand-50 text-brand-800 ring-brand-100", amber: "bg-amber-50 text-amber-900 ring-amber-200", blue: "bg-sky-50 text-sky-800 ring-sky-200", dark: "bg-stone-800 text-white" }[tone];
  return <span title={title} className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold ring-1 ring-inset ring-transparent ${c}`}>{children}</span>;
}
