"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Loader2, Mic, Pencil, Trash2, X } from "lucide-react";
import { useRecorder } from "@/lib/useRecorder";

/* Notes you can type or speak, then edit or delete later.
   NoteComposer: a box with a microphone. While recording, the mic turns into a send button; tap it and the
   recording is transcribed (same AI transcription as Voice) and added. Typed text is added with the Add button
   or Cmd/Ctrl+Enter. */

export function NoteComposer({ onSubmit, placeholder = "Add a note", initial = "", submitLabel = "Add", onCancel, autoFocus, compact }: {
  onSubmit: (text: string) => Promise<void> | void; placeholder?: string; initial?: string; submitLabel?: string; onCancel?: () => void; autoFocus?: boolean; compact?: boolean;
}) {
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const rec = useRecorder("note");
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const el = box.current; if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }, [text]);
  useEffect(() => { if (autoFocus) { const el = box.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); } }, [autoFocus]);

  async function submit(body: string) {
    const t = body.trim();
    if (!t || saving) return;
    setSaving(true);
    try { await onSubmit(t); setText(""); } finally { setSaving(false); }
  }
  async function micButton() {
    if (rec.state === "transcribing" || saving) return;
    if (rec.state === "recording") {
      const heard = await rec.stop();
      if (heard) await submit(text.trim() ? `${text.trim()} ${heard}` : heard);
      return;
    }
    await rec.start();
  }
  const recording = rec.state === "recording", transcribing = rec.state === "transcribing";

  return (
    <div className="space-y-1">
      <div className={`flex items-end gap-2 rounded-lg border bg-white p-1.5 pl-3 transition ${recording ? "border-red-300 ring-4 ring-red-50" : "border-stone-200 focus-within:border-stone-300 focus-within:ring-4 focus-within:ring-stone-100"}`}>
        <textarea ref={box} rows={1} value={text} onChange={(e) => setText(e.target.value)} disabled={recording || transcribing}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(text); } if (e.key === "Escape" && onCancel) onCancel(); }}
          placeholder={recording ? "Listening… tap the arrow when you're done" : transcribing ? "Writing it down…" : placeholder}
          className={`min-w-0 flex-1 resize-none bg-transparent py-1.5 outline-none placeholder:text-stone-400 disabled:text-stone-400 ${compact ? "text-sm" : "text-[15px]"}`} />
        {onCancel && !recording && !transcribing && <button type="button" onClick={onCancel} className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700" aria-label="Cancel"><X className="h-4 w-4" /></button>}
        {text.trim() && !recording && !transcribing && (
          <button type="button" className="btn min-h-9 px-3 py-1.5 text-sm" disabled={saving} onClick={() => submit(text)}>{saving ? "Saving…" : submitLabel}</button>
        )}
        <button type="button" onClick={micButton} disabled={transcribing || saving}
          aria-label={recording ? "Done, add this note" : "Speak a note"} title={recording ? "Done: add this note" : "Speak instead of typing"}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition ${recording ? "animate-pulse bg-red-600 text-white" : transcribing ? "bg-stone-100 text-stone-500" : "text-stone-500 hover:bg-stone-100 hover:text-stone-900"}`}>
          {transcribing ? <Loader2 className="h-4 w-4 animate-spin" /> : recording ? <ArrowUp className="h-4 w-4" strokeWidth={2.5} /> : <Mic className="h-[18px] w-[18px]" />}
        </button>
      </div>
      {rec.error && <p className="px-1 text-xs text-red-700">{rec.error}</p>}
    </div>
  );
}

export type NoteItem = { id: string; body: string; at: string; edited?: string | null; label?: string; readOnly?: boolean };

/** A list of notes, each editable (type or speak) and deletable. */
export function NoteList({ notes, onEdit, onDelete, empty }: { notes: NoteItem[]; onEdit: (id: string, body: string) => Promise<void>; onDelete: (id: string) => Promise<void>; empty?: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  if (!notes.length) return empty ? <p className="px-1 text-sm text-stone-400">{empty}</p> : null;
  const when = (s: string) => new Date(s).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  return (
    <ul className="space-y-2">
      {notes.map((n) => (
        <li key={n.id} className="group rounded-lg border border-stone-200/80 bg-stone-50/60 px-3 py-2">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span>{when(n.at)}{n.label ? ` · ${n.label}` : ""}{n.edited ? ` · edited ${when(n.edited)}` : ""}</span>
            {!n.readOnly && editing !== n.id && (
              <span className="ml-auto flex gap-0.5 opacity-60 transition group-hover:opacity-100">
                <button type="button" onClick={() => setEditing(n.id)} className="rounded-md p-1 hover:bg-white hover:text-stone-900" aria-label="Edit note"><Pencil className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={async () => { if (confirm("Delete this note?")) await onDelete(n.id); }} className="rounded-md p-1 hover:bg-white hover:text-red-700" aria-label="Delete note"><Trash2 className="h-3.5 w-3.5" /></button>
              </span>
            )}
          </div>
          {editing === n.id
            ? <div className="mt-1.5"><NoteComposer compact autoFocus initial={n.body} submitLabel="Save" onCancel={() => setEditing(null)} onSubmit={async (t) => { await onEdit(n.id, t); setEditing(null); }} /></div>
            : <p className="mt-0.5 whitespace-pre-wrap text-sm text-stone-800">{n.body}</p>}
        </li>
      ))}
    </ul>
  );
}
