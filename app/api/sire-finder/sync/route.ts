import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/config";
import { serverSupabase } from "@/lib/supabase/server";
import { syncCalendar } from "@/lib/server/sireCalendar";
import { abs, genex, saleBookLots, selectSires, stGenetics, toIso, type AiRow } from "@/lib/server/sireSources";
import { isCronRequest } from "@/lib/server/cronAuth";

// Refreshes everything Sire Finder shows: the AAA sale calendar, the AI studs' Angus lineups, and every bull in
// posted Angus sale books. Brian can run it from the page (POST, his session); Vercel Cron runs it every Saturday
// morning after AAA's Friday EPD update (GET, needs CRON_SECRET + SUPABASE_SERVICE_ROLE_KEY).

export const maxDuration = 60;
type Sb = Awaited<ReturnType<typeof serverSupabase>>;

async function run(sb: Sb) {
  const report: Record<string, unknown> = {};
  const calendar = await syncCalendar(sb).catch((e: Error) => ({ error: e.message }));
  report.calendar = calendar;

  // Keep the first-seen date on bulls already loaded, so saved searches can count what's really new.
  const { data: prev } = await sb.from("sf_offers").select("kind,stud,reg_no,lot,imported_at").in("import_batch", ["auto-ai", "auto-salebook"]);
  const seen = new Map((prev ?? []).map((o: { kind: string; stud: string | null; reg_no: string | null; lot: string | null; imported_at: string }) => [`${o.kind}|${o.stud ?? ""}|${o.reg_no ?? o.lot}`, o.imported_at]));
  const stamp = (r: { kind: string; stud: string | null; reg_no: string | null; lot: string | null }) => seen.get(`${r.kind}|${r.stud ?? ""}|${r.reg_no ?? r.lot}`) ?? new Date().toISOString();

  // AI studs: each one replaced as a whole, so retired sires drop off.
  const studs: [string, () => Promise<AiRow[]>][] = [["Select Sires", selectSires], ["ABS", abs], ["Genex", genex], ["ST Genetics", stGenetics]];
  const ai: Record<string, unknown> = {};
  await Promise.all(studs.map(async ([name, fn]) => {
    try {
      const rows = (await fn()).filter((r) => r.name && Object.keys(r.eval.epd).length);
      if (!rows.length) { ai[name] = "no sires found"; return; }
      await sb.from("sf_offers").delete().eq("kind", "ai").eq("stud", name).eq("import_batch", "auto-ai");
      const seenKey = new Set<string>();
      const out = rows.filter((r) => { const k = r.reg_no ?? r.lot ?? r.name; if (seenKey.has(k)) return false; seenKey.add(k); return true; })
        .map((r) => ({ ...r, import_batch: "auto-ai", imported_at: stamp(r) }));
      for (let i = 0; i < out.length; i += 300) { const { error } = await sb.from("sf_offers").insert(out.slice(i, i + 300)); if (error) throw new Error(error.message); }
      ai[name] = { sires: out.length, priced: out.filter((r) => r.price != null).length };
    } catch (e) { ai[name] = `failed: ${(e as Error).message}`; }
  }));
  report.ai = ai;

  // Sale-book bulls: every bull in a posted, searchable Angus sale book. Sales are matched to (or added to) the calendar.
  try {
    const lots = await saleBookLots();
    const { data: ranches } = await sb.from("sf_ranches").select("id,name,match_terms");
    const terms = (ranches ?? []).flatMap((r: { id: string; name: string; match_terms: string[] }) => (r.match_terms.length ? r.match_terms : [r.name]).map((t) => ({ id: r.id, t: t.toLowerCase() })))
      .sort((a: { t: string }, b: { t: string }) => b.t.length - a.t.length);
    const ranchFor = (s: string) => terms.find((x: { t: string }) => s.toLowerCase().includes(x.t))?.id ?? null;
    const books = new Map<string, { name: string; start_date: string; city: string | null; state: string | null; book_url: string; ranch_id: string | null; bull_sale: boolean; source: string; updated_at: string }>();
    for (const l of lots) {
      const d = toIso(l.saleDate); if (!d || !l.bookName) continue;
      const loc = (l.saleLocation ?? "").trim(); const sm = loc.match(/,\s*([A-Za-z .]+)$/);
      books.set(l.bookSlug, { name: l.bookName.trim(), start_date: d, city: sm ? loc.slice(0, sm.index).trim() : loc || null, state: sm ? sm[1].trim().slice(0, 20) : null,
        book_url: `https://www.pasturetopublish.com/salebooks/${l.ranchSlug}/${l.bookSlug}/flip-book/`, ranch_id: ranchFor(`${l.ranchName} ${l.bookName}`), bull_sale: true, source: "angus_salebooks", updated_at: new Date().toISOString() });
    }
    // A book's sale is usually already on the calendar under a slightly different name: reuse that row.
    const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const dates = [...new Set([...books.values()].map((b) => b.start_date))];
    const { data: existing } = await sb.from("sf_sales").select("name,start_date").in("start_date", dates);
    for (const b of books.values()) {
      const hit = (existing ?? []).find((x: { name: string; start_date: string }) => x.start_date === b.start_date && (norm(x.name) === norm(b.name) || norm(x.name).includes(norm(b.name)) || norm(b.name).includes(norm(x.name))));
      if (hit) b.name = hit.name;
    }
    const bookRows = [...books.values()];
    for (let i = 0; i < bookRows.length; i += 300) { const { error } = await sb.from("sf_sales").upsert(bookRows.slice(i, i + 300), { onConflict: "name,start_date" }); if (error) throw new Error(error.message); }
    const { data: saleIds } = await sb.from("sf_sales").select("id,name,start_date,ranch_id").in("name", [...new Set(bookRows.map((b) => b.name))]);
    const saleOf = new Map((saleIds ?? []).map((s: { id: string; name: string; start_date: string; ranch_id: string | null }) => [`${s.name}|${s.start_date}`, s]));
    const offers = lots.map((l) => {
      const b = books.get(l.bookSlug); const s = b ? saleOf.get(`${b.name}|${b.start_date}`) : undefined;
      if (!s) return null;
      const r = { kind: "pasture" as const, stud: null, reg_no: l.regNumber || null, lot: l.lotNumber || null };
      return { ...r, sale_id: s.id, ranch_id: s.ranch_id, name: l.name?.replace(/\s*\[.*\]\s*$/, "").trim() || null, breed: "Angus", birth_date: toIso(l.dateOfBirth), sire_name: l.sireName?.replace(/^[+*#%\s]+/, "") || null,
        mgs_name: l.maternalGrandSire?.replace(/^[+*#%\s]+/, "") || null, eval: null, price: null, price_unit: "head", url: l.lotWebLink || b?.book_url || null, notes: l.ranchName || null, import_batch: "auto-salebook", imported_at: stamp(r) };
    }).filter((x): x is NonNullable<typeof x> => !!x);
    await sb.from("sf_offers").delete().eq("kind", "pasture").eq("import_batch", "auto-salebook");
    const uniq = new Map(offers.map((o) => [`${o.sale_id}|${o.reg_no ?? o.name}`, o]));
    const all = [...uniq.values()];
    for (let i = 0; i < all.length; i += 300) { const { error } = await sb.from("sf_offers").insert(all.slice(i, i + 300)); if (error) throw new Error(error.message); }
    report.saleBooks = { bulls: all.length, books: bookRows.length };
  } catch (e) { report.saleBooks = `failed: ${(e as Error).message}`; }
  return report;
}

export async function POST() {
  const sb = await serverSupabase();
  const { data: staff } = await sb.rpc("is_staff");
  if (!staff) return NextResponse.json({ error: "Staff only" }, { status: 403 });
  return NextResponse.json(await run(sb));
}

export async function GET(req: Request) {
  if (!isCronRequest(req)) return new Response("unauthorized", { status: 401 });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) { console.error("sire-finder sync: SUPABASE_SERVICE_ROLE_KEY not set"); return NextResponse.json({ skipped: "SUPABASE_SERVICE_ROLE_KEY not set" }); }
  const result = await run(createClient(SUPABASE_URL, key, { auth: { persistSession: false } }) as unknown as Sb);
  console.log("sire-finder sync ran", JSON.stringify(result).slice(0, 500));
  return NextResponse.json(result);
}
