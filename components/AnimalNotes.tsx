"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { NoteComposer, NoteList, type NoteItem } from "@/components/Notes";

/* Brian's notes on one animal: separate cards he can add (typed or spoken), edit and delete.
   Saved on the animal's record (activities table, kind "note"), so the same notes show on the animal's
   page and in Descriptions, where every card is used when drafting his sale book write-up. */

type Row = { id: string; details: string | null; occurred_at: string; updated_at: string | null };

export function useAnimalNotes(animalId: string) {
  const [notes, setNotes] = useState<NoteItem[] | null>(null);
  const reload = useCallback(async () => {
    const { data } = await supabase().from("activities").select("id,details,occurred_at,updated_at").eq("animal_id", animalId).eq("kind", "note").order("occurred_at", { ascending: true });
    setNotes(((data ?? []) as Row[]).map((r) => ({ id: r.id, body: r.details ?? "", at: r.occurred_at, edited: r.updated_at })));
  }, [animalId]);
  useEffect(() => { setNotes(null); reload(); }, [reload]);
  const add = async (body: string) => {
    const { data: me } = await supabase().auth.getUser();
    const { error } = await supabase().from("activities").insert({ animal_id: animalId, kind: "note", details: body, created_by: me.user?.email ?? null });
    if (error) throw error;
    await reload();
  };
  const edit = async (id: string, body: string) => { await supabase().from("activities").update({ details: body, updated_at: new Date().toISOString() }).eq("id", id); await reload(); };
  const remove = async (id: string) => { await supabase().from("activities").delete().eq("id", id); await reload(); };
  return { notes, add, edit, remove };
}

export default function AnimalNotes({ animalId, placeholder, empty }: { animalId: string; placeholder?: string; empty?: string }) {
  const { notes, add, edit, remove } = useAnimalNotes(animalId);
  return (
    <div className="space-y-2">
      {notes === null ? <p className="text-sm text-stone-400">Loading notes…</p> : <NoteList notes={notes} onEdit={edit} onDelete={remove} empty={empty} />}
      <NoteComposer onSubmit={add} placeholder={placeholder ?? "Add a note about him: looks, structure, feet, disposition, who he fits"} />
    </div>
  );
}
