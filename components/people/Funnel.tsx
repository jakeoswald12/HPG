"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { STATUSES, currentStatus, statusBar, statusesFor, type StatusKey } from "@/lib/status";
import { setPersonStatuses, type PersonRow } from "@/lib/people";
import StatusSelect from "@/components/people/StatusSelect";

/* Funnel view of the People tab: one column per status, left to right, like a deals board.
   Drag a card to another column to change that person's status (or use the status pill on the card). */

const STEP = 100; // cards drawn per column before "Show more", so a column of 800 stays quick

export default function Funnel({ rows, onError }: { rows: PersonRow[]; onError: (msg: string) => void }) {
  const cols = useMemo(() => {
    const m = new Map<StatusKey, PersonRow[]>(STATUSES.map((s) => [s.key, []]));
    for (const p of rows) m.get(currentStatus(p))!.push(p);
    return m;
  }, [rows]);
  const [limit, setLimit] = useState<Record<string, number>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<StatusKey | null>(null);

  async function move(id: string, to: StatusKey) {
    const p = rows.find((r) => r.person_id === id);
    if (!p || currentStatus(p) === to) return;
    try { await setPersonStatuses(id, statusesFor(to, p.auto_status)); }
    catch (e) { onError(e instanceof Error ? e.message : String(e)); }
  }

  return (
    <div className="flex min-h-[60vh] gap-3 overflow-x-auto pb-1 md:min-h-0 md:flex-1">
      {STATUSES.map((s) => {
        const list = cols.get(s.key)!;
        const head = list.reduce((a, p) => a + (p.head || 0), 0);
        const n = limit[s.key] ?? STEP;
        return (
          <section key={s.key} aria-label={s.label}
            className={`flex w-72 shrink-0 flex-col rounded-xl border bg-stone-50 transition-colors lg:w-auto lg:min-w-52 lg:flex-1 ${over === s.key ? "border-stone-400 bg-stone-100" : "border-stone-200"}`}
            onDragOver={(e) => { if (dragging) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over !== s.key) setOver(s.key); } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === s.key ? null : o)); }}
            onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain") || dragging; setOver(null); setDragging(null); if (id) move(id, s.key); }}>
            <header className="shrink-0 border-b border-stone-200 px-3 pb-2 pt-3">
              <div className={`mb-2 h-1 rounded-full ${statusBar(s.key)}`} />
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-stone-900">{s.label}</h2>
                <span className="text-sm tabular-nums text-stone-500">{list.length.toLocaleString()}</span>
              </div>
              <div className="text-xs text-stone-500">{head.toLocaleString()} head bought</div>
            </header>
            <div className="flex-1 space-y-2 overflow-y-auto p-2 md:min-h-0">
              {list.slice(0, n).map((p) => (
                <article key={p.person_id} draggable
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.person_id); e.dataTransfer.effectAllowed = "move"; setDragging(p.person_id); }}
                  onDragEnd={() => { setDragging(null); setOver(null); }}
                  className={`cursor-grab rounded-lg border border-stone-200 bg-white p-3 shadow-[0_1px_2px_rgba(28,25,23,0.05)] transition hover:border-stone-300 hover:shadow-sm active:cursor-grabbing ${dragging === p.person_id ? "opacity-40" : ""}`}>
                  <Link href={`/people/${p.person_id}`} draggable={false} className="block truncate font-medium text-stone-900 hover:underline">{p.first_name} {p.last_name}</Link>
                  {p.ranch && p.ranch.trim() !== `${p.first_name} ${p.last_name}`.trim() && <div className="truncate text-sm text-stone-500">{p.ranch}</div>}
                  <div className="truncate text-sm text-stone-500">{[p.city, p.state].filter(Boolean).join(", ") || "No location"}</div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <StatusSelect p={p} onError={onError} />
                    <span className="text-sm tabular-nums text-stone-600"><span className="font-semibold text-stone-900">{p.head || 0}</span> head</span>
                  </div>
                </article>
              ))}
              {list.length > n && (
                <button className="w-full rounded-lg py-2 text-sm font-medium text-stone-600 hover:bg-stone-200/60 hover:text-stone-900"
                  onClick={() => setLimit((l) => ({ ...l, [s.key]: n + STEP }))}>Show {Math.min(STEP, list.length - n)} more of {(list.length - n).toLocaleString()}</button>
              )}
              {!list.length && <div className="rounded-lg border border-dashed border-stone-300 py-6 text-center text-sm text-stone-400">{dragging ? "Drop here" : "No one here"}</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
