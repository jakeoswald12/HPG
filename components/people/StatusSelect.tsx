"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { STATUSES, currentStatus, statusesFor, statusTone, type StatusKey } from "@/lib/status";
import { setPersonStatuses, type PersonRow } from "@/lib/people";

/* The status pill on the People table and on funnel cards. It's a real dropdown: tap it to change the status
   right there. Picking the automatic status (marked "auto") clears any hand pick so it keeps updating itself. */
export default function StatusSelect({ p, onError }: { p: PersonRow; onError?: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const cur = currentStatus(p);
  return (
    <label className={`relative inline-flex items-center rounded-md ring-1 ring-inset ${statusTone(cur)} ${busy ? "opacity-60" : ""}`}
      title={cur === "closed" && p.closed_reason ? `Closed: ${p.closed_reason}` : "Change status"}
      onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <select aria-label="Status" disabled={busy} value={cur}
        className="cursor-pointer appearance-none bg-transparent py-0.5 pl-1.5 pr-5 text-xs font-medium outline-none"
        onChange={async (e) => {
          setBusy(true);
          try { await setPersonStatuses(p.person_id, statusesFor(e.target.value as StatusKey, p.auto_status)); }
          catch (err) { onError?.(err instanceof Error ? err.message : String(err)); }
          finally { setBusy(false); }
        }}>
        {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}{s.key === p.auto_status ? " (auto)" : ""}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1 h-3 w-3 opacity-60" />
    </label>
  );
}
