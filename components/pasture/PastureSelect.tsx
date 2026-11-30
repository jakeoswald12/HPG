"use client";
import { isCurrent, type LandData } from "@/lib/pasture";

/** A plain dropdown of pastures, grouped by ground. "" = no pasture. Timber, row crop and former ground are left out. */
export default function PastureSelect({ land, value, onChange, className = "", none = "No pasture", allowAll }: {
  land: LandData | undefined; value: string; onChange: (v: string) => void; className?: string; none?: string; allowAll?: string;
}) {
  return (
    <select className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Pasture">
      {allowAll && <option value="all">{allowAll}</option>}
      <option value="">{none}</option>
      {(land?.tracts ?? []).filter(isCurrent).map((t) => {
        const ps = (land?.pastures ?? []).filter((p) => p.tract_id === t.id && p.use === "pasture");
        if (!ps.length) return null;
        return (
          <optgroup key={t.id} label={`${t.name}${t.tenure === "rented" ? " (rented)" : ""}`}>
            {ps.map((p) => <option key={p.id} value={p.id}>{land!.pastures.filter((x) => x.tract_id === t.id).length === 1 ? t.name : `${t.name} · ${p.name}`}</option>)}
          </optgroup>
        );
      })}
    </select>
  );
}
