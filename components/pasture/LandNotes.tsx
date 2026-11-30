"use client";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { addLandNote, deleteLandNote, updateLandNote, type LandNote } from "@/lib/pasture";
import { shortDate } from "@/lib/format";

/* Notes on one farm or one parcel: as many as Brian wants, newest first. Add, edit in place, delete. */

const who = (email: string | null) => (!email || email === "imported" ? null : email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));

export default function LandNotes({ notes, on, reload, safe }: {
  notes: LandNote[]; on: { tract_id: string } | { pasture_id: string };
  reload: () => Promise<unknown>; safe: (f: () => Promise<void>) => void;
}) {
  const mine = notes.filter((n) => ("tract_id" in on ? n.tract_id === on.tract_id : n.pasture_id === on.pasture_id));
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");

  const add = () => { if (!draft.trim()) return; safe(async () => { await addLandNote(on, draft); setDraft(""); setAdding(false); await reload(); }); };
  const save = (n: LandNote) => {
    if (!text.trim() || text.trim() === n.body) { setEditing(null); return; }
    safe(async () => { await updateLandNote(n.id, text); setEditing(null); await reload(); });
  };
  const remove = (n: LandNote) => { if (confirm("Delete this note?")) safe(async () => { await deleteLandNote(n.id); await reload(); }); };

  return (
    <div className="card space-y-2 p-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="h2">Notes{mine.length ? ` (${mine.length})` : ""}</h2>
        {!adding && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add note</button>}
      </div>
      {adding && <div className="space-y-2">
        <textarea className="input min-h-20" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Water, fence, gate code, who to call…"
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add(); if (e.key === "Escape") { setAdding(false); setDraft(""); } }} />
        <div className="flex gap-2">
          <button className="btn min-h-9 px-3 text-sm" disabled={!draft.trim()} onClick={add}>Save note</button>
          <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => { setAdding(false); setDraft(""); }}>Cancel</button>
        </div>
      </div>}
      {mine.length === 0 && !adding && <p className="px-1 text-sm text-stone-500">No notes yet.</p>}
      <ul className="divide-y divide-stone-100">
        {mine.map((n) => (
          <li key={n.id} className="px-1 py-2">
            {editing === n.id ? <div className="space-y-2">
              <textarea className="input min-h-20" autoFocus value={text} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save(n); if (e.key === "Escape") setEditing(null); }} />
              <div className="flex gap-2">
                <button className="btn min-h-9 px-3 text-sm" disabled={!text.trim()} onClick={() => save(n)}>Save</button>
                <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </div> : <>
              <p className="whitespace-pre-wrap text-sm text-stone-800">{n.body}</p>
              <div className="mt-1 flex items-center gap-1 text-xs text-stone-500">
                <span className="flex-1">{[shortDate(n.created_at), who(n.created_by), n.updated_at.slice(0, 16) !== n.created_at.slice(0, 16) ? "edited" : null].filter(Boolean).join(" · ")}</span>
                <button className="rounded p-1.5 hover:bg-stone-100" aria-label="Edit note" onClick={() => { setEditing(n.id); setText(n.body); }}><Pencil className="h-3.5 w-3.5" /></button>
                <button className="rounded p-1.5 text-red-700 hover:bg-red-50" aria-label="Delete note" onClick={() => remove(n)}><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </>}
          </li>
        ))}
      </ul>
    </div>
  );
}
