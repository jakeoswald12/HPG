import { NextResponse } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";

// Pulls the American Angus Association sale calendar (angus.org/marketplace/sale-calendar) for the next 12 months
// into sf_sales, so Sire Finder knows which ranches sell when, and links each sale to a ranch on the list.
// Runs as the signed-in staff member (RLS), when Brian taps "Refresh sale calendar".

export const maxDuration = 60;

const SKIP = /female|heifer|embryo|semen|feeder|calf|frozen|dispersion|\bshow\b|ladies|cow sale|bred|pairs|donor|steer|commercial|mtg|meeting|field day|futurity|banquet|tour|annual meeting|conference/i;
const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const us = (d: string) => { const m = d.match(/(\d{2})\/(\d{2})\/(\d{2})/); return m ? `20${m[3]}-${m[1]}-${m[2]}` : null; };
const fmt = (d: Date) => `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;

type Row = { name: string; start_date: string; end_date: string | null; city: string | null; state: string | null; book_url: string | null; bull_sale: boolean };

export async function POST() {
  const sb = await serverSupabase();
  const { data: staff } = await sb.rpc("is_staff");
  if (!staff) return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const from = new Date(), to = new Date(); to.setFullYear(to.getFullYear() + 1);
  const base = `https://www.angus.org/marketplace/sale-calendar?dtBeginDate=${fmt(from)}&dtEndDate=${fmt(to)}&sBeginDate=${fmt(from)}&sEndDate=${fmt(to)}&EventType.Value=10&bKeepType=true&PageRequest.iPageSize=50&PageRequest.bSortAsc=true`;
  const rows = new Map<string, Row>();
  let pages = 0;
  for (let p = 1; p <= 40; p++) {
    const res = await fetch(`${base}&PageRequest.iStartRow=${(p - 1) * 50}&PageRequest.GridPage=${p}`, { headers: { "user-agent": "Mozilla/5.0 (HPG Sire Finder)" }, cache: "no-store" });
    if (!res.ok) { if (p === 1) return NextResponse.json({ error: `angus.org answered ${res.status}` }, { status: 502 }); break; }
    const html = await res.text();
    pages++;
    let added = 0;
    for (const tr of html.split(/<tr[\s>]/i).slice(1)) {
      const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
      if (tds.length < 3) continue;
      const date = strip(tds[0]), name = strip(tds[1]), loc = strip(tds[2]);
      const [d1, d2] = date.split(/\s*-\s*/).map(us);
      if (!d1 || !name) continue;
      const key = `${name}|${d1}`;
      if (rows.has(key)) continue;
      added++;
      // Long-running listings (AI studs, year-round online stores) and non-bull events are left out.
      if (d2 && (new Date(d2).getTime() - new Date(d1).getTime()) / 86400000 > 21) continue;
      if (SKIP.test(name) && !/bull/i.test(name)) continue;
      const place = loc.split("(")[0].trim();
      const sm = place.match(/,\s*([A-Z]{2})\s*$/);
      const city = sm ? place.slice(0, sm.index).split(",").pop()!.trim() : null;
      const book = tr.match(/href="(https?:\/\/[^"]*(?:pasturetopublish|salebook|flip|issuu|dvauction|liveauctions|superiorlivestock)[^"]*)"/i)?.[1] ?? null;
      rows.set(key, { name, start_date: d1, end_date: d2 ?? null, city, state: sm?.[1] ?? null, book_url: book, bull_sale: /bull/i.test(name) });
    }
    if (!added) break;
  }
  const list = [...rows.values()];
  if (!list.length) return NextResponse.json({ error: "No sales found on the calendar page. The page layout may have changed." }, { status: 502 });

  // Link to ranches on the list by name.
  const { data: ranches } = await sb.from("sf_ranches").select("id,name,match_terms");
  const terms = (ranches ?? []).flatMap((r: { id: string; name: string; match_terms: string[] }) => (r.match_terms.length ? r.match_terms : [r.name]).map((t) => ({ id: r.id, t: t.toLowerCase() })))
    .sort((a: { t: string }, b: { t: string }) => b.t.length - a.t.length);
  const withRanch = list.map((r) => ({ ...r, ranch_id: terms.find((x: { t: string }) => r.name.toLowerCase().includes(x.t))?.id ?? null, updated_at: new Date().toISOString(), source: "angus_calendar" }));
  for (let i = 0; i < withRanch.length; i += 300) {
    const { error } = await sb.from("sf_sales").upsert(withRanch.slice(i, i + 300), { onConflict: "name,start_date" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ pages, sales: list.length, linked: withRanch.filter((r) => r.ranch_id).length, withBooks: list.filter((r) => r.book_url).length });
}
