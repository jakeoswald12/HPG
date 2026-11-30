"use client";
import { useState } from "react";
import { landData, moveAnimals, today } from "@/lib/pasture";
import { useCached } from "@/lib/cache";
import PastureSelect from "@/components/pasture/PastureSelect";

/** Pick a pasture + date and move the given animals there. Used by the Herd bulk bar, a pasture's animal list
    and an animal's profile. */
export default function MoveForm({ ids, initial = "", onDone, compact, hasCows = true }: {
  ids: string[]; initial?: string; onDone?: (moved: number) => void; compact?: boolean; hasCows?: boolean;
}) {
  const land = useCached("land", () => landData());
  const [to, setTo] = useState(initial);
  const [on, setOn] = useState(today());
  const [calves, setCalves] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setErr(null);
    try { onDone?.(await moveAnimals(ids, to || null, on, calves)); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className={`flex flex-wrap items-end gap-2 ${compact ? "" : "sm:flex-nowrap"}`}>
      <label className="min-w-48 flex-1"><span className="label">Move to</span>
        <PastureSelect land={land} value={to} onChange={setTo} none="Off pasture (none)" /></label>
      <label className="w-40"><span className="label">On</span>
        <input type="date" className="input" value={on} max={today()} onChange={(e) => setOn(e.target.value || today())} /></label>
      <button className="btn" disabled={busy || !ids.length} onClick={go}>{busy ? "Moving…" : ids.length > 1 ? `Move ${ids.length}` : "Move"}</button>
      {hasCows && <label className="flex w-full items-center gap-2 text-sm text-stone-600">
        <input type="checkbox" className="h-4 w-4" checked={calves} onChange={(e) => setCalves(e.target.checked)} />
        Take calves with their mothers (calves under 8 months)
      </label>}
      {err && <p className="w-full text-sm text-red-700">{err}</p>}
    </div>
  );
}
