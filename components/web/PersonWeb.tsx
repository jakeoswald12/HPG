"use client";
// The "Website" card on a person's page: interest tag, their favorites (live), Brian's suggestions, catalogs and recent activity.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Globe, Heart, Plus, Printer, Sparkles, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { InterestChip, WEB_CATALOG_YEAR, WEBSITE_URL, ago, eventLabel, mins, type WebPerson } from "@/lib/web";

type Lot = { id: string; lot_number: string; name: string | null; breed: string | null };
type Ev = { at: string; kind: string; title: string | null; path: string | null; catalog_lot_id: string | null; seconds: number | null; meta: Record<string, unknown> | null };

export default function PersonWeb({ personId }: { personId: string }) {
  const [w, setW] = useState<WebPerson | null | undefined>(undefined);
  const [favs, setFavs] = useState<{ lot: Lot; added_at: string; source: string | null }[]>([]);
  const [lists, setLists] = useState<string[]>([]);
  const [picks, setPicks] = useState<{ lot: Lot; note: string | null }[]>([]);
  const [events, setEvents] = useState<Ev[]>([]);
  const [requests, setRequests] = useState<{ kind: string; created_at: string; sale_year: number; mailed_at: string | null }[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [note, setNote] = useState("");
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data: wp } = await sb.from("web_people").select("*").eq("person_id", personId).maybeSingle();
    setW((wp as WebPerson | null) ?? null);
    const vids: string[] = (wp as WebPerson | null)?.visitor_ids ?? [];
    const orFilter = [`person_id.eq.${personId}`, ...(vids.length ? [`visitor_id.in.(${vids.join(",")})`] : [])].join(",");
    const { data: fl } = await sb.from("favorite_lists").select("id").or(orFilter);
    const listIds = (fl ?? []).map((x: { id: string }) => x.id); setLists(listIds);
    if (listIds.length) {
      const { data: fi } = await sb.from("favorite_items").select("added_at,source,catalog_lots(id,lot_number,name,breed)").in("list_id", listIds).order("added_at");
      const seen = new Set<string>();
      setFavs(((fi ?? []) as unknown as { added_at: string; source: string | null; catalog_lots: Lot }[]).filter((x) => x.catalog_lots && !seen.has(x.catalog_lots.id) && seen.add(x.catalog_lots.id)).map((x) => ({ lot: x.catalog_lots, added_at: x.added_at, source: x.source })));
    } else setFavs([]);
    const { data: sp } = await sb.from("staff_picks").select("note,catalog_lots(id,lot_number,name,breed)").eq("person_id", personId).order("created_at");
    setPicks(((sp ?? []) as unknown as { note: string | null; catalog_lots: Lot }[]).filter((x) => x.catalog_lots).map((x) => ({ lot: x.catalog_lots, note: x.note })));
    if (vids.length) {
      const { data: ev } = await sb.from("site_events").select("at,kind,title,path,catalog_lot_id,seconds,meta").in("visitor_id", vids).neq("kind", "engage").order("at", { ascending: false }).limit(200);
      setEvents((ev ?? []) as Ev[]);
    } else setEvents([]);
    setRequests(((await sb.from("catalog_requests").select("kind,created_at,sale_year,mailed_at").eq("person_id", personId).order("created_at", { ascending: false })).data ?? []) as never);
  }, [personId]);

  useEffect(() => { load(); const t = setInterval(load, 20_000); window.addEventListener("hp:picks", load); return () => { clearInterval(t); window.removeEventListener("hp:picks", load); }; }, [load]);
  useEffect(() => {
    if (!adding || lots.length) return;
    supabase().from("catalog_lots").select("id,lot_number,name,breed").eq("sale_year", WEB_CATALOG_YEAR).neq("gender", "Cow").then(({ data }: { data: unknown }) =>
      setLots(((data ?? []) as Lot[]).sort((a, b) => Number(a.lot_number) - Number(b.lot_number))));
  }, [adding, lots.length]);

  const lotNo = useMemo(() => {
    const m = new Map<string, string>();
    [...favs.map((f) => f.lot), ...picks.map((p) => p.lot), ...lots].forEach((l) => m.set(l.id, l.lot_number));
    return m;
  }, [favs, picks, lots]);

  // Which bulls they lingered on (top dwell)
  const dwell = useMemo(() => {
    const m = new Map<string, number>();
    events.filter((e) => e.kind === "bull_dwell" && e.catalog_lot_id).forEach((e) => m.set(e.catalog_lot_id!, (m.get(e.catalog_lot_id!) ?? 0) + (e.seconds ?? 0)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [events]);

  async function addPick(lot: Lot) {
    const { data: me } = await supabase().auth.getUser();
    await supabase().from("staff_picks").upsert({ person_id: personId, catalog_lot_id: lot.id, note: note.trim() || null, created_by: me.user?.email ?? null });
    setNote(""); setQ(""); setAdding(false); load(); window.dispatchEvent(new Event("hp:picks"));
  }
  async function removePick(lot: Lot) { await supabase().from("staff_picks").delete().eq("person_id", personId).eq("catalog_lot_id", lot.id); load(); window.dispatchEvent(new Event("hp:picks")); }

  if (w === undefined) return null;
  const favIds = new Set(favs.map((f) => f.lot.id));
  const matches = q ? lots.filter((l) => `${l.lot_number} ${l.name}`.toLowerCase().includes(q.toLowerCase()) && !picks.some((p) => p.lot.id === l.id)).slice(0, 8) : [];
  const timeline = events.map((e) => ({ e, label: eventLabel(e, e.catalog_lot_id ? lotNo.get(e.catalog_lot_id) : null) })).filter((x) => x.label);

  return (
    <div className="card md:col-span-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h2 flex items-center gap-2"><Globe className="h-5 w-5 text-stone-400" /> Website</h2>
        <div className="flex items-center gap-2">
          {w && <InterestChip level={w.interest} className="!text-sm !px-3 !py-1" />}
          {(favs.length > 0 || picks.length > 0) && <Link href={`/print/favorites/${personId}`} target="_blank" className="btn-ghost !min-h-9 !px-3 !text-sm"><Printer className="h-4 w-4" /> Print their list</Link>}
        </div>
      </div>
      {!w && favs.length === 0 && <p className="mt-2 text-sm text-stone-500">Hasn&apos;t been on the website yet (or hasn&apos;t filled out a form there).</p>}
      {w && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[["Last visit", ago(w.last_seen)], ["Visits", w.visits], ["Time on site", mins(w.engaged_seconds)], ["Bulls looked at", w.bulls_viewed], ["Favorites", w.favorites], ["Catalogs", `${w.mailed ? `${w.mailed} mailed` : ""}${w.mailed && w.digital ? " · " : ""}${w.digital ? `${w.digital} digital` : ""}` || "—"]].map(([l, v]) => (
            <div key={l as string} className="rounded-xl bg-stone-50 px-3 py-2"><div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">{l}</div><div className="text-lg font-semibold">{v}</div></div>
          ))}
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <div>
          <div className="label flex items-center gap-1.5"><Heart className="h-3.5 w-3.5" /> Their favorites ({favs.length})</div>
          {favs.length === 0 ? <p className="text-sm text-stone-500">None saved yet.</p> : (
            <ul className="divide-y divide-stone-100 text-sm">
              {favs.map((f) => (
                <li key={f.lot.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span><b className="tabular-nums">Lot {f.lot.lot_number}</b> · {f.lot.name}</span>
                  <span className="shrink-0 text-xs text-stone-400">{ago(f.added_at)}</span>
                </li>
              ))}
            </ul>
          )}
          {lists[0] && <a className="mt-2 inline-block text-xs text-stone-500 underline" href={`${WEBSITE_URL}/list/${lists[0]}`} target="_blank" rel="noreferrer">See it the way they see it →</a>}
        </div>

        <div>
          <div className="label flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Brian&apos;s suggestions ({picks.length})</div>
          <p className="mb-2 text-xs text-stone-500">They see these on their favorites page under &ldquo;Brian&apos;s suggestions.&rdquo; Their own favorites can&apos;t be changed here.</p>
          <ul className="divide-y divide-stone-100 text-sm">
            {picks.map((p) => (
              <li key={p.lot.id} className="flex items-center justify-between gap-2 py-1.5">
                <span><b className="tabular-nums">Lot {p.lot.lot_number}</b> · {p.lot.name}{favIds.has(p.lot.id) && <span className="ml-1.5 text-xs text-emerald-700">♥ they saved it</span>}{p.note && <span className="block text-xs text-stone-500">“{p.note}”</span>}</span>
                <button onClick={() => removePick(p.lot)} className="text-stone-400 hover:text-red-600" aria-label="Remove suggestion"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          {adding ? (
            <div className="mt-2 space-y-2 rounded-xl border border-stone-200 p-2">
              <input autoFocus className="input !min-h-10 py-1.5 text-sm" placeholder="Lot number or name" value={q} onChange={(e) => setQ(e.target.value)} />
              <input className="input !min-h-10 py-1.5 text-sm" placeholder="Note for them (optional) — e.g. calving ease for your heifers" value={note} onChange={(e) => setNote(e.target.value)} />
              <ul>{matches.map((l) => <li key={l.id}><button onClick={() => addPick(l)} className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-stone-100"><b>Lot {l.lot_number}</b> · {l.name} <span className="text-xs text-stone-400">{l.breed}</span></button></li>)}</ul>
              <button onClick={() => { setAdding(false); setQ(""); }} className="text-xs text-stone-500 underline">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setAdding(true)} className="btn-ghost mt-2 !min-h-9 !px-3 !text-sm"><Plus className="h-4 w-4" /> Suggest a bull</button>
          )}
        </div>

        <div>
          <div className="label">What they&apos;ve been doing</div>
          {dwell.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {dwell.map(([lid, s]) => <span key={lid} className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">Lot {lotNo.get(lid) ?? "?"} · {mins(s)}</span>)}
            </div>
          )}
          {requests.map((r, i) => <p key={i} className="text-xs text-stone-600">{r.kind === "mail" ? `Asked for a mailed ${r.sale_year} catalog${r.mailed_at ? " · mailed" : " · not mailed yet"}` : `Got the digital ${r.sale_year} catalog`} · {ago(r.created_at)}</p>)}
          <ul className="mt-2 space-y-1 text-sm">
            {(showAll ? timeline : timeline.slice(0, 8)).map(({ e, label }, i) => (
              <li key={i} className="flex justify-between gap-2"><span className="text-stone-700">{label}</span><span className="shrink-0 text-xs text-stone-400">{ago(e.at)}</span></li>
            ))}
          </ul>
          {timeline.length > 8 && <button onClick={() => setShowAll((s) => !s)} className="mt-1 text-xs text-stone-500 underline">{showAll ? "Show less" : `Show all ${timeline.length}`}</button>}
        </div>
      </div>
    </div>
  );
}
