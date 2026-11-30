"use client";
// Website activity for one bull in the online sale catalog: views, favorites, and a card for every buyer who saved him.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye, Heart, Star } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { InterestChip, WEBSITE_URL, ago, type Interest } from "@/lib/web";

type Lot = { id: string; sale_year: number; lot_number: string };
type Fan = { person_id: string; name: string; place: string; interest: Interest | null; added_at: string; picked: boolean; others: number };

export default function BullWeb({ animalId }: { animalId: string }) {
  const [lot, setLot] = useState<Lot | null | undefined>(undefined);
  const [views, setViews] = useState({ total: 0, people: 0 });
  const [favs, setFavs] = useState({ total: 0, anon: 0 });
  const [fans, setFans] = useState<Fan[]>([]);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data: cl } = await sb.from("catalog_lots").select("id,sale_year,lot_number").eq("animal_id", animalId).order("sale_year", { ascending: false }).limit(1);
      const l = (cl?.[0] ?? null) as Lot | null;
      setLot(l);
      if (!l) return;
      const path = `/bulls/${l.lot_number}`;
      const [{ data: ev }, { data: fi }, { data: sp }] = await Promise.all([
        sb.from("site_events").select("visitor_id,kind").or(`and(kind.eq.view,path.eq.${path}),and(kind.eq.bull_dwell,catalog_lot_id.eq.${l.id})`),
        sb.from("favorite_items").select("added_at,favorite_lists(visitor_id,person_id)").eq("catalog_lot_id", l.id),
        sb.from("staff_picks").select("person_id").eq("catalog_lot_id", l.id),
      ]);
      const evs = (ev ?? []) as { visitor_id: string; kind: string }[];
      // A page view is logged on open; older visits only have the time-on-page record, so count whichever exists per visit.
      const pageViews = evs.filter((e) => e.kind === "view").length;
      setViews({ total: Math.max(pageViews, evs.filter((e) => e.kind === "bull_dwell").length), people: new Set(evs.map((e) => e.visitor_id)).size });
      const items = ((fi ?? []) as unknown as { added_at: string; favorite_lists: { visitor_id: string; person_id: string | null } | null }[]).filter((x) => x.favorite_lists);
      const byPerson = new Map<string, string>(); let anon = 0; const seen = new Set<string>();
      items.forEach((x) => {
        const fl = x.favorite_lists!;
        if (seen.has(fl.visitor_id + (fl.person_id ?? ""))) return; seen.add(fl.visitor_id + (fl.person_id ?? ""));
        if (fl.person_id) { const cur = byPerson.get(fl.person_id); if (!cur || x.added_at < cur) byPerson.set(fl.person_id, x.added_at); } else anon++;
      });
      setFavs({ total: byPerson.size + anon, anon });
      const pids = [...byPerson.keys()];
      if (!pids.length) { setFans([]); return; }
      const picked = new Set(((sp ?? []) as { person_id: string }[]).map((p) => p.person_id));
      const [{ data: ps }, { data: wp }, { data: lists }] = await Promise.all([
        sb.from("people").select("id,first_name,last_name,city,state").in("id", pids),
        sb.from("web_people").select("person_id,interest").in("person_id", pids),
        sb.from("favorite_lists").select("person_id,favorite_items(catalog_lot_id)").in("person_id", pids).eq("sale_year", l.sale_year),
      ]);
      const interest = new Map(((wp ?? []) as { person_id: string; interest: Interest }[]).map((w) => [w.person_id, w.interest]));
      const others = new Map<string, Set<string>>();
      ((lists ?? []) as unknown as { person_id: string; favorite_items: { catalog_lot_id: string }[] }[]).forEach((li) => {
        const s = others.get(li.person_id) ?? new Set<string>(); li.favorite_items.forEach((f) => f.catalog_lot_id !== l.id && s.add(f.catalog_lot_id)); others.set(li.person_id, s);
      });
      setFans(((ps ?? []) as { id: string; first_name: string; last_name: string; city: string | null; state: string | null }[]).map((p) => ({
        person_id: p.id, name: `${p.first_name} ${p.last_name}`.trim(), place: [p.city, p.state].filter(Boolean).join(", "), interest: interest.get(p.id) ?? null,
        added_at: byPerson.get(p.id)!, picked: picked.has(p.id), others: others.get(p.id)?.size ?? 0,
      })).sort((a, b) => b.added_at.localeCompare(a.added_at)));
    })();
  }, [animalId]);

  if (!lot) return null; // not in the online catalog
  return (
    <div className="card space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="h2">Website activity</h2>
        <a className="text-xs text-stone-500 underline" href={`${WEBSITE_URL}/bulls/${lot.lot_number}`} target="_blank" rel="noreferrer">Lot {lot.lot_number} on the site ↗</a>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-stone-50 p-3"><div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500"><Eye className="h-3.5 w-3.5" /> Views</div>
          <div className="text-2xl font-bold tabular-nums">{views.total}</div><div className="text-xs text-stone-500">{views.people} {views.people === 1 ? "person" : "people"}</div></div>
        <div className="rounded-xl bg-stone-50 p-3"><div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500"><Heart className="h-3.5 w-3.5" /> Favorites</div>
          <div className="text-2xl font-bold tabular-nums">{favs.total}</div><div className="text-xs text-stone-500">{favs.anon ? `${favs.anon} not signed up yet` : "all known buyers"}</div></div>
      </div>
      {fans.length === 0 ? <p className="text-sm text-stone-500">{favs.total ? "Only visitors who haven't filled in the catalog form have saved him so far." : "Nobody has saved him yet."}</p> : (
        <div className="space-y-2">
          {fans.map((f) => (
            <Link key={f.person_id} href={`/people/${f.person_id}`} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2.5 hover:border-stone-400">
              <div className="min-w-0">
                <div className="truncate font-semibold">{f.name}</div>
                <div className="truncate text-xs text-stone-500">{[f.place, `saved ${ago(f.added_at)}`, f.others ? `+${f.others} other bull${f.others === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {f.picked && <span title="Also in Brian's suggestions for this buyer" className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800"><Star className="h-3 w-3" /> Brian&apos;s pick</span>}
                <InterestChip level={f.interest} />
              </div>
            </Link>))}
        </div>)}
    </div>
  );
}
