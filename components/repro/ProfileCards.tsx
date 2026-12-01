"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useCached } from "@/lib/cache";
import { reproData } from "@/lib/breeding";
import { landData, pastureLabel } from "@/lib/pasture";
import { adj205, calvingSeasonKey, cowSeason, day, daysBetween, eventSeasonKey, seasonLabel, STATE_LABEL, type Sire } from "@/lib/repro";
import { Pill } from "@/components/repro/ui";

/* Breeding history on a cow's page: each season's services, preg check, due date, the calf and its weaning weight,
   plus calving interval and days open. Calves already registered at AAA count too, so older years show up. */
export function CowBreedingCard({ cowId }: { cowId: string }) {
  const data = useCached("repro", () => reproData());
  const [kids, setKids] = useState<{ id: string; tattoo: string | null; name: string | null; birth_date: string | null; sex: string | null; sire_name: string | null; perf: Record<string, unknown> | null }[]>([]);
  useEffect(() => {
    supabase().from("v_animal_latest").select("id,tattoo,name,birth_date,sex,sire_name,eval").eq("dam_id", cowId).order("birth_date").limit(40)
      .then(({ data: k }: { data: { id: string; tattoo: string | null; name: string | null; birth_date: string | null; sex: string | null; sire_name: string | null; eval: { perf?: Record<string, unknown> } | null }[] | null }) =>
        setKids((k ?? []).map((x) => ({ ...x, perf: x.eval?.perf ?? null }))));
  }, [cowId]);
  const sires = useMemo(() => new Map((data?.sires ?? []).map((s) => [s.id, s])), [data]);
  if (!data) return null;
  const mine = data.events.filter((e) => e.cow_id === cowId);
  const calvs = data.calvings.filter((c) => c.dam_id === cowId);
  const keys = new Set<string>([...mine.map((e) => eventSeasonKey(e, sires)), ...calvs.map((c) => calvingSeasonKey(c.born_on)), ...kids.filter((k) => k.birth_date).map((k) => calvingSeasonKey(k.birth_date!))]);
  const seasons = [...keys].sort((a, b) => b.split("-")[1].localeCompare(a.split("-")[1]) || (b.startsWith("fall") ? 1 : -1));
  if (!seasons.length) return null;
  const births = [...new Set([...calvs.map((c) => c.born_on), ...kids.map((k) => k.birth_date).filter(Boolean) as string[]])].sort();
  const intervals = births.slice(1).map((b, i) => daysBetween(births[i], b)).filter((d) => d > 250);
  const avgInt = intervals.length ? Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length) : null;
  const name = (id: string | null) => (id ? sires.get(id)?.name ?? "?" : null);
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="h2">Breeding history</h2>
        <span className="text-xs text-stone-500">{births.length} calf{births.length === 1 ? "" : "s"}{avgInt ? ` · calving interval ${avgInt} days avg` : ""}</span>
      </div>
      <div className="space-y-2.5">
        {seasons.slice(0, 8).map((k) => {
          const s = cowSeason(cowId, k, data.events, data.calvings, sires);
          const [, y] = k.split("-");
          const kid = kids.find((x) => x.birth_date && calvingSeasonKey(x.birth_date) === k);
          const calf = s.calving;
          const w = data.weanings.find((x) => (calf && x.calving_id === calf.id) || (kid && x.calf_animal_id === kid.id));
          const bw = calf?.birth_wt ?? (kid?.perf?.["Birth Wt"] != null ? Number(kid.perf["Birth Wt"]) : null);
          const born = calf?.born_on ?? kid?.birth_date ?? null;
          const wnAdj = w && born ? adj205(w.weight, bw, daysBetween(born, w.weighed_on)) : kid?.perf?.["WN Adj WT"] != null ? Number(kid.perf["WN Adj WT"]) : null;
          const conceived = s.likelyService?.event_on ?? s.checks[s.checks.length - 1]?.est_bred_on ?? null;
          const prevBirth = births.filter((b) => conceived && b < conceived).pop();
          return (
            <div key={k} className="border-l-2 border-stone-200 pl-3 text-sm">
              <div className="flex flex-wrap items-center gap-2"><b>{k.startsWith("spring") ? "Spring" : "Fall"} {y}</b>
                {s.state !== "none" && s.state !== "calved" && <Pill tone={s.state === "open" ? "red" : s.state === "confirmed" ? "green" : "blue"}>{STATE_LABEL[s.state]}</Pill>}
                {s.due && s.state !== "calved" && s.state !== "open" && <span className="text-stone-600">due {day(s.due, true)}</span>}
                {prevBirth && conceived && <span className="text-xs text-stone-500">{daysBetween(prevBirth, conceived)} days open</span>}
              </div>
              {s.services.map((e) => <div key={e.id} className="text-stone-600">{e.kind === "ai" ? "AI" : "Pasture"} · {day(e.event_on, true)} · {name(e.sire_id)}{e.status === "pending" && <> <Pill tone="amber">Waiting for OK</Pill></>}</div>)}
              {s.checks.map((e) => <div key={e.id} className="text-stone-600">Preg check {day(e.event_on, true)}: {e.result === "open" ? "open" : `${e.days_preg} days`}</div>)}
              {(calf || kid) && <div>Calf: {kid ? <Link className="font-medium underline" href={`/animals/${kid.id}`}>{kid.tattoo ?? kid.name}</Link> : <b>{calf?.calf_tag ?? "untagged"}</b>}
                {" "}· {day(born, true)} · {(calf?.sex ?? (kid?.sex === "female" ? "heifer" : kid?.sex)) ?? ""}{bw ? ` · ${Math.round(bw)} lb` : ""}
                {calf?.calving_ease && calf.calving_ease > 1 ? ` · ease ${calf.calving_ease}` : ""}
                {" "}· {calf ? name(calf.sire_id) ?? "sire ?" : kid?.sire_name}{calf?.sire_check === "check" && <> <Pill tone="amber">DNA check</Pill></>}
                {wnAdj ? <span className="text-stone-600"> · weaned {w ? `${w.weight} lb, ` : ""}adj. {Math.round(wnAdj)}</span> : null}</div>}
            </div>
          );
        })}
      </div>
      <Link href="/breeding" className="text-sm underline">Breeding book →</Link>
    </div>
  );
}

/* A bull's breeding scorecard: cows he covered (AI or pasture), how many settled, calves, birth weights. */
export function BullScorecard({ animalId }: { animalId: string }) {
  const data = useCached("repro", () => reproData());
  const land = useCached("land", () => landData());
  const sires = useMemo(() => new Map((data?.sires ?? []).map((s) => [s.id, s])), [data]);
  const me = data?.sires.find((s) => s.animal_id === animalId) as Sire | undefined;
  if (!data || !me) return null;
  const svc = data.events.filter((e) => e.sire_id === me.id && e.kind !== "preg_check" && e.status === "confirmed");
  if (!svc.length && !data.bulls.some((b) => b.sire_id === me.id)) return null;
  const bySeason = new Map<string, typeof svc>();
  svc.forEach((e) => { const k = eventSeasonKey(e, sires); bySeason.set(k, [...(bySeason.get(k) ?? []), e]); });
  const rows = [...bySeason.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([k, list]) => {
    const cows = [...new Set(list.map((e) => e.cow_id))];
    const outcomes = cows.map((c) => cowSeason(c, k, data.events, data.calvings, sires));
    const known = outcomes.filter((o) => o.state === "confirmed" || o.state === "calved" || o.state === "open" || (o.checks.length && o.likelySire !== me.id));
    const settled = outcomes.filter((o) => (o.state === "confirmed" || o.state === "calved") && o.likelySire === me.id);
    const calves = data.calvings.filter((c) => c.sire_id === me.id && calvingSeasonKey(c.born_on) === k);
    const bws = calves.map((c) => c.birth_wt).filter((x): x is number => x != null);
    const ai = list.filter((e) => e.kind === "ai").length;
    return { k, cows: cows.length, ai, known: known.length, settled: settled.length, calves: calves.length, bw: bws.length ? Math.round(bws.reduce((a, b) => a + b, 0) / bws.length) : null, hard: calves.filter((c) => (c.calving_ease ?? 1) >= 3).length };
  });
  const tot = rows.reduce((a, r) => ({ known: a.known + r.known, settled: a.settled + r.settled }), { known: 0, settled: 0 });
  const stints = data.bulls.filter((b) => b.sire_id === me.id).sort((a, b) => b.turned_in.localeCompare(a.turned_in));
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="h2">Breeding scorecard</h2>
        <span className="text-xs text-stone-500">{me.kind === "ai" ? "AI sire" : "Herd bull"} · {me.gestation_days}-day gestation{tot.known ? ` · settled ${Math.round((tot.settled / tot.known) * 100)}% overall` : ""}</span>
      </div>
      {rows.length > 0 && <table className="grid-t">
        <thead><tr><th>Season</th><th className="text-right">Cows</th><th className="text-right">Settled</th><th className="text-right">Calves</th><th className="text-right">Avg BW</th><th className="text-right">Hard pulls</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.k}><td>{seasonLabel(r.k).replace(" calving", "")}</td><td className="text-right tabular-nums">{r.cows}{r.ai ? <span className="text-xs text-stone-400"> ({r.ai} AI)</span> : ""}</td>
            <td className="text-right tabular-nums">{r.known ? `${r.settled} of ${r.known} (${Math.round((r.settled / r.known) * 100)}%)` : <span className="text-xs text-stone-400">not checked</span>}</td>
            <td className="text-right tabular-nums">{r.calves || ""}</td><td className="text-right tabular-nums">{r.bw ?? ""}</td><td className="text-right tabular-nums">{r.calves ? r.hard : ""}</td></tr>))}
        </tbody>
      </table>}
      <p className="text-xs text-stone-500">Settled = preg checked bred or calved to him, out of the cows he covered whose outcome is known.</p>
      {stints.length > 0 && <div className="text-sm"><b>Pastures:</b> {stints.map((b) => `${pastureLabel(b.pasture_id, land)} ${day(b.turned_in)}–${b.turned_out ? day(b.turned_out) : "now"}`).join(" · ")}</div>}
    </div>
  );
}
