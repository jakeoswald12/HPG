"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useCached } from "@/lib/cache";
import { landData, pastureLabel } from "@/lib/pasture";
import { refreshHerd } from "@/lib/animals";
import { shortDate } from "@/lib/format";
import MoveForm from "@/components/pasture/MoveForm";

/** On an animal's page: which pasture it's on, a quick way to move it, and where it's been. */
export default function AnimalPasture({ animalId, sex }: { animalId: string; sex: string | null }) {
  const land = useCached("land", () => landData());
  const [cur, setCur] = useState<string | null | undefined>(undefined);
  const [moves, setMoves] = useState<{ id: number; pasture_id: string | null; moved_on: string }[]>([]);
  const [open, setOpen] = useState(false);
  const load = async () => {
    const sb = supabase();
    const [{ data: a }, { data: m }] = await Promise.all([
      sb.from("animals").select("pasture_id").eq("id", animalId).single(),
      sb.from("pasture_moves").select("id,pasture_id,moved_on").eq("animal_id", animalId).order("moved_on", { ascending: false }).order("id", { ascending: false }).limit(8),
    ]);
    setCur((a?.pasture_id as string | null) ?? null); setMoves(m ?? []);
  };
  useEffect(() => { load(); }, [animalId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (cur === undefined) return null;
  const here = pastureLabel(cur, land);
  return (
    <div className="card space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="h2">Pasture</h2>
        <button className="text-sm underline" onClick={() => setOpen(!open)}>{open ? "Cancel" : "Move"}</button>
      </div>
      <p className="text-sm">{cur ? <Link className="font-semibold underline" href="/pasture">{here || "a pasture"}</Link> : <span className="text-stone-500">Not on a pasture</span>}
        {cur && moves[0]?.pasture_id === cur && <span className="text-stone-500"> · since {shortDate(moves[0].moved_on)}</span>}</p>
      {open && <MoveForm ids={[animalId]} initial={cur ?? ""} hasCows={sex === "female"} onDone={async () => { setOpen(false); await load(); refreshHerd(true); }} />}
      {moves.length > 1 && <details className="text-sm">
        <summary className="cursor-pointer text-stone-500">Where it&apos;s been</summary>
        <ul className="mt-1 space-y-0.5">{moves.map((m) => <li key={m.id} className="flex justify-between gap-2"><span>{m.pasture_id ? pastureLabel(m.pasture_id, land) || "(deleted pasture)" : "Off pasture"}</span><span className="tabular-nums text-stone-500">{shortDate(m.moved_on)}</span></li>)}</ul>
      </details>}
    </div>
  );
}
