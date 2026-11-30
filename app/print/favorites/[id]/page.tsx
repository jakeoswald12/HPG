"use client";
// Printable list of a buyer's website favorites (and Brian's suggestions) — offered at check-in.
import { use, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Row = { id: string; lot_number: string; name: string | null; breed: string | null; birth_date: string | null; sire_name: string | null; mgs_name: string | null; animal_id: string | null; pick?: boolean; note?: string | null };
const T = ["CED", "BW", "WW", "YW", "Milk", "Marb", "$M", "$B"];

export default function PrintFavorites({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [epds, setEpds] = useState<Record<string, Record<string, number>>>({});

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data: p } = await sb.from("people").select("first_name,last_name").eq("id", id).single();
      setName(p ? `${p.first_name} ${p.last_name}` : "");
      const { data: vs } = await sb.from("site_visitors").select("id").eq("person_id", id);
      const vids = (vs ?? []).map((v: { id: string }) => v.id);
      const { data: fl } = await sb.from("favorite_lists").select("id").or([`person_id.eq.${id}`, ...(vids.length ? [`visitor_id.in.(${vids.join(",")})`] : [])].join(","));
      const lids = (fl ?? []).map((x: { id: string }) => x.id);
      const sel = "id,lot_number,name,breed,birth_date,sire_name,mgs_name,animal_id";
      const favs = lids.length ? ((await sb.from("favorite_items").select(`catalog_lots(${sel})`).in("list_id", lids)).data ?? []).map((x: { catalog_lots: unknown }) => x.catalog_lots as Row) : [];
      const picks = ((await sb.from("staff_picks").select(`note,catalog_lots(${sel})`).eq("person_id", id)).data ?? []).map((x: { note: string | null; catalog_lots: unknown }) => ({ ...(x.catalog_lots as Row), pick: true, note: x.note }));
      const all = new Map<string, Row>();
      [...favs, ...picks].filter(Boolean).forEach((r) => all.set(r.id, { ...all.get(r.id), ...r, pick: all.has(r.id) ? false : r.pick }));
      const list = [...all.values()].sort((a, b) => Number(a.lot_number) - Number(b.lot_number));
      setRows(list);
      const aids = list.map((r) => r.animal_id).filter(Boolean) as string[];
      if (aids.length) {
        const { data: ev } = await sb.from("evaluations").select("animal_id,as_of,data").in("animal_id", aids).order("as_of", { ascending: false });
        const m: Record<string, Record<string, number>> = {};
        (ev ?? []).forEach((e: { animal_id: string; data: { epd?: Record<string, number> } }) => { if (!m[e.animal_id] && e.data?.epd) m[e.animal_id] = e.data.epd; });
        setEpds(m);
      }
      setTimeout(() => window.print(), 700);
    })();
  }, [id]);

  if (!rows) return <p className="p-8">Loading…</p>;
  return (
    <div className="mx-auto max-w-[8in] bg-white p-6 text-stone-900 print:p-0">
      <div className="flex items-end justify-between border-b-2 border-stone-900 pb-2">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-stone-500">High Point Genetics</p><h1 className="text-2xl font-bold">{name}&apos;s bulls</h1></div>
        <p className="text-xs text-stone-500">{rows.length} bulls · ♥ saved online · ★ Brian&apos;s pick</p>
      </div>
      <table className="mt-3 w-full text-[11px]">
        <thead><tr className="border-b border-stone-400 text-left text-[9.5px] uppercase tracking-wider text-stone-500"><th className="py-1">Lot</th><th></th><th>Bull</th><th>Born</th>{T.map((t) => <th key={t} className="text-right">{t}</th>)}<th className="w-20 pl-3">Bid limit</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="break-inside-avoid border-b border-stone-200 align-top">
              <td className="py-2 pr-2 text-lg font-bold leading-none">{r.lot_number}</td>
              <td className="py-2 pr-1">{r.pick ? "★" : "♥"}</td>
              <td className="py-2 pr-2"><b>{r.name}</b><div className="text-stone-500">{r.breed} · {r.sire_name} × {r.mgs_name}</div>{r.note && <div className="italic text-stone-600">“{r.note}”</div>}</td>
              <td className="py-2 pr-2 whitespace-nowrap">{r.birth_date}</td>
              {T.map((t) => <td key={t} className="py-2 text-right tabular-nums">{r.animal_id ? epds[r.animal_id]?.[t] ?? "—" : "—"}</td>)}
              <td className="py-2 pl-3"><div className="mt-3 border-b border-stone-500" /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="mt-6 text-stone-500">No saved bulls.</p>}
    </div>
  );
}
