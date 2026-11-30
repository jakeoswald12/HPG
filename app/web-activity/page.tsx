"use client";
// Website analytics for highpointbulls.com: traffic, conversions, which bulls are drawing interest, hot prospects,
// and the queue of printed catalogs to mail.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Download, Globe, Mail } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { Segmented } from "@/components/DataTable";
import { ChartCard, Empty, Stat } from "@/components/viz/core";
import { LineChart } from "@/components/viz/LineChart";
import { InterestChip, WEB_CATALOG_YEAR, WEBSITE_URL, ago, mins, type LotInterest, type WebPerson } from "@/lib/web";

type Visitor = { id: string; person_id: string | null; first_seen: string; last_seen: string; visits: number; page_views: number; engaged_seconds: number; city: string | null; region: string | null; country: string | null; device: string | null; first_referrer: string | null; utm_source: string | null; utm_campaign: string | null; touch_code: string | null; prefs: { weights?: Record<string, number> } | null };
type Ev = { visitor_id: string; at: string; kind: string; path: string | null; title: string | null; catalog_lot_id: string | null; seconds: number | null };
type Req = { id: number; first_name: string; last_name: string; email: string; phone: string | null; address1: string | null; city: string | null; state: string | null; zip: string | null; kind: string; created_at: string; mailed_at: string | null; person_id: string | null; sale_year: number };
type Lot = { id: string; lot_number: string; name: string | null; breed: string | null };

const DAY = 864e5;
const day = (iso: string) => Math.floor(new Date(iso).getTime() / DAY);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const source = (v: Visitor) => {
  if (v.touch_code) return "Mailer / text (personal link)";
  if (v.utm_source) return `${v.utm_source}${v.utm_campaign ? ` · ${v.utm_campaign}` : ""}`;
  if (!v.first_referrer) return "Direct / typed in";
  try {
    const h = new URL(v.first_referrer).hostname.replace(/^www\./, "");
    if (/google\./.test(h)) return "Google";
    if (/facebook|fb\.|instagram/.test(h)) return "Facebook / Instagram";
    if (/dvauction/.test(h)) return "DVAuction";
    if (/angus/.test(h)) return "Angus.org / Angus Media";
    return h;
  } catch { return "Other"; }
};
function csvDownload(name: string, rows: (string | number | null)[][]) {
  const text = rows.map((r) => r.map((c) => { const s = String(c ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click();
}

export default function WebActivity() {
  const [days, setDays] = useState<"7" | "30" | "90" | "365">("30");
  const [vis, setVis] = useState<Visitor[] | null>(null);
  const [events, setEvents] = useState<Ev[]>([]);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [people, setPeople] = useState<(WebPerson & { people: { first_name: string; last_name: string } | null })[]>([]);
  const [lotsInt, setLotsInt] = useState<LotInterest[]>([]);
  const [lots, setLots] = useState<Map<string, Lot>>(new Map());
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [showMailed, setShowMailed] = useState(false);
  const [mailer, setMailer] = useState<{ codes: number; scans: number; books: number } | null>(null);
  const [mailerBusy, setMailerBusy] = useState(false);
  const CAMPAIGN = "2027-save-the-date";

  async function load() {
    const sb = supabase();
    const since = new Date(Date.now() - Number(days) * DAY).toISOString();
    const [{ data: v }, { data: r }, { data: wp }, { data: li }, { data: cl }] = await Promise.all([
      sb.from("site_visitors").select("id,person_id,first_seen,last_seen,visits,page_views,engaged_seconds,city,region,country,device,first_referrer,utm_source,utm_campaign,touch_code,prefs").gte("last_seen", since).limit(5000),
      sb.from("catalog_requests").select("id,first_name,last_name,email,phone,address1,city,state,zip,kind,created_at,mailed_at,person_id,sale_year").order("created_at", { ascending: false }).limit(2000),
      sb.from("web_people").select("*,people(first_name,last_name)").order("points", { ascending: false }).limit(200),
      sb.from("lot_interest").select("*").eq("sale_year", WEB_CATALOG_YEAR),
      sb.from("catalog_lots").select("id,lot_number,name,breed").eq("sale_year", WEB_CATALOG_YEAR),
    ]);
    setVis((v ?? []) as Visitor[]); setReqs((r ?? []) as Req[]); setPeople((wp ?? []) as never); setLotsInt((li ?? []) as LotInterest[]);
    setLots(new Map(((cl ?? []) as Lot[]).map((l) => [l.id, l])));
    // events in pages of 1000
    const all: Ev[] = [];
    for (let from = 0; from < 30000; from += 1000) {
      const { data } = await sb.from("site_events").select("visitor_id,at,kind,path,title,catalog_lot_id,seconds").gte("at", since).order("at").range(from, from + 999);
      all.push(...((data ?? []) as Ev[])); if (!data || data.length < 1000) break;
    }
    setEvents(all);
    const [{ count: codes }, { count: scans }, { count: books }] = await Promise.all([
      sb.from("mail_codes").select("code", { count: "exact", head: true }).eq("campaign", CAMPAIGN),
      sb.from("mail_codes").select("code", { count: "exact", head: true }).eq("campaign", CAMPAIGN).not("first_scan_at", "is", null),
      sb.from("mail_codes").select("code", { count: "exact", head: true }).eq("campaign", CAMPAIGN).not("book_requested_at", "is", null),
    ]);
    setMailer({ codes: codes ?? 0, scans: scans ?? 0, books: books ?? 0 });
    const pids = [...new Set(((v ?? []) as Visitor[]).map((x) => x.person_id).filter(Boolean))] as string[];
    if (pids.length) {
      const { data: ps } = await sb.from("people").select("id,first_name,last_name").in("id", pids.slice(0, 500));
      setNames(new Map((ps ?? []).map((p: { id: string; first_name: string; last_name: string }) => [p.id, `${p.first_name} ${p.last_name}`])));
    }
  }
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = useMemo(() => {
    const v = vis ?? [];
    const since = Date.now() - Number(days) * DAY;
    const sessions = new Map<string, Set<string>>();
    const daily = new Map<number, { visitors: Set<string>; views: number; leads: number; favs: number }>();
    const bump = (d: number) => { if (!daily.has(d)) daily.set(d, { visitors: new Set(), views: 0, leads: 0, favs: 0 }); return daily.get(d)!; };
    const pages = new Map<string, { views: number; visitors: Set<string> }>();
    let views = 0, engaged = 0, favs = 0, shares = 0, prints = 0, dvClicks = 0;
    const funnel = { visitors: new Set<string>(), sawBull: new Set<string>(), favorited: new Set<string>(), shared: new Set<string>() };
    events.forEach((e) => {
      const d = bump(day(e.at)); d.visitors.add(e.visitor_id); funnel.visitors.add(e.visitor_id);
      if (e.kind === "view") {
        views++; d.views++;
        const key = (e.path ?? "/").replace(/^\/bulls\/[^/]+$/, "/bulls/[lot]").replace(/^\/list\/.+/, "/list/[shared]");
        const p = pages.get(key) ?? { views: 0, visitors: new Set() }; p.views++; p.visitors.add(e.visitor_id); pages.set(key, p);
      }
      if (e.kind === "engage" || e.kind === "bull_dwell") engaged += e.seconds ?? 0;
      if (e.kind === "bull_dwell") funnel.sawBull.add(e.visitor_id);
      if (e.kind === "fav") { favs++; d.favs++; funnel.favorited.add(e.visitor_id); }
      if (e.kind === "catalog") d.leads++;
      if (e.kind === "share_list") { shares++; funnel.shared.add(e.visitor_id); }
      if (e.kind === "print_list") { prints++; funnel.shared.add(e.visitor_id); }
      if (e.kind === "click" && e.title === "dvauction_register") dvClicks++;
    });
    const newV = v.filter((x) => new Date(x.first_seen).getTime() >= since);
    const known = v.filter((x) => x.person_id);
    const newLeads = reqs.filter((r) => new Date(r.created_at).getTime() >= since);
    const visitsTotal = v.reduce((a, x) => a + x.visits, 0);
    // geography / devices / sources
    const count = <T,>(arr: T[], key: (t: T) => string) => { const m = new Map<string, number>(); arr.forEach((t) => m.set(key(t), (m.get(key(t)) ?? 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const geo = count(v, (x) => (x.country && x.country !== "US" ? x.country : x.region || "Unknown"));
    const devices = count(v, (x) => x.device ?? "Unknown");
    const sources = count(v, source).map(([k, n]) => [k, n, v.filter((x) => source(x) === k && x.person_id).length] as const);
    // priorities people pick
    const pri = new Map<string, number>();
    v.forEach((x) => Object.entries(x.prefs?.weights ?? {}).forEach(([k, w]) => { if (w > 0) pri.set(k, (pri.get(k) ?? 0) + 1); }));
    // bulls
    const perLot = new Map<string, { viewers: Set<string>; seconds: number; favs: number }>();
    events.forEach((e) => {
      if (!e.catalog_lot_id) return;
      const r = perLot.get(e.catalog_lot_id) ?? { viewers: new Set(), seconds: 0, favs: 0 };
      if (e.kind === "bull_dwell") { r.viewers.add(e.visitor_id); r.seconds += e.seconds ?? 0; }
      if (e.kind === "fav") r.favs++;
      perLot.set(e.catalog_lot_id, r);
    });
    const totalFavsNow = new Map(lotsInt.map((l) => [l.catalog_lot_id, l]));
    const bulls = [...lots.values()].map((l) => ({ l, live: totalFavsNow.get(l.id), recent: perLot.get(l.id) }))
      .map((x) => ({ ...x, score: (x.live?.favorites ?? 0) * 5 + (x.recent?.viewers.size ?? 0) * 2 + (x.recent?.seconds ?? 0) / 60 }))
      .sort((a, b) => b.score - a.score);
    const chart = [...daily.entries()].sort((a, b) => a[0] - b[0]);
    return { views, engaged, favs, shares, prints, dvClicks, newV, known, newLeads, visitsTotal, geo, devices, sources, pri, bulls, chart, pages: [...pages.entries()].sort((a, b) => b[1].views - a[1].views), funnel };
  }, [vis, events, reqs, lotsInt, lots, days]);

  const queue = reqs.filter((r) => r.kind === "mail" && (showMailed || !r.mailed_at));
  async function markMailed(ids: number[], on = true) {
    await supabase().from("catalog_requests").update({ mailed_at: on ? new Date().toISOString() : null }).in("id", ids);
    setReqs((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, mailed_at: on ? new Date().toISOString() : null } : r)));
  }
  const exportLabels = () => {
    const rows = reqs.filter((r) => r.kind === "mail" && !r.mailed_at);
    csvDownload(`catalog-mailing-labels-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["First Name", "Last Name", "Address", "City", "State", "ZIP", "Email", "Phone", "Requested"],
      ...rows.map((r) => [r.first_name, r.last_name, r.address1, r.city, r.state, r.zip, r.email, r.phone, r.created_at.slice(0, 10)]),
    ]);
  };

  async function makeCodes() {
    setMailerBusy(true);
    const { data, error } = await supabase().rpc("mailer_generate", { p_campaign: CAMPAIGN });
    setMailerBusy(false);
    if (error) return alert(error.message);
    alert(`${data} new mailer codes created.`); load();
  }
  async function mailMerge() {
    const rows: (string | number | null)[][] = [["Name", "First Name", "Address", "City", "State", "ZIP", "Code", "QR: Mail me the sale book", "QR: Browse the bulls online", "Is customer"]];
    for (let from = 0; from < 20000; from += 1000) {
      const { data } = await supabase().from("mail_codes").select("code,name,first_name,line1,city,state,zip,person_id,prospect_id").eq("campaign", CAMPAIGN).order("state").range(from, from + 999);
      (data ?? []).forEach((m: { code: string; name: string | null; first_name: string | null; line1: string | null; city: string | null; state: string | null; zip: string | null; person_id: string | null; prospect_id: number | null }) =>
        rows.push([m.name, m.first_name, m.line1, m.city, m.state, m.zip, m.code, `${WEBSITE_URL}/m/${m.code}/book`, `${WEBSITE_URL}/m/${m.code}`, m.prospect_id ? "no" : "yes"]));
      if (!data || data.length < 1000) break;
    }
    csvDownload(`mailer-${CAMPAIGN}-mail-merge.csv`, rows);
  }

  if (!vis) return <div className="p-6">Loading website activity…</div>;
  const unmailed = reqs.filter((r) => r.kind === "mail" && !r.mailed_at);
  const yesterday = Date.now() - DAY;
  const today = { leads: reqs.filter((r) => new Date(r.created_at).getTime() >= yesterday).length, hot: people.filter((p) => p.interest === "hot").length };

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 py-6 md:px-5 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="h1 flex items-center gap-2"><Globe className="h-7 w-7 text-stone-400" /> Web Analytics</h1>
          <p className="text-sm text-stone-500">highpointbulls.com · catalog shown: {WEB_CATALOG_YEAR} lots · <a className="underline" href={WEBSITE_URL} target="_blank" rel="noreferrer">open the website</a></p>
        </div>
        <Segmented label="Range" value={days} onChange={setDays} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["365", "1 year"]] as const} />
      </div>

      {/* Today */}
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-2 bg-stone-900 text-white">
        <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">Last 24 hours</span>
        <span><b className="text-xl">{today.leads}</b> new catalog request{today.leads === 1 ? "" : "s"}</span>
        <span><b className="text-xl">{unmailed.length}</b> printed catalog{unmailed.length === 1 ? "" : "s"} waiting to mail</span>
        <span><b className="text-xl">{today.hot}</b> hot prospect{today.hot === 1 ? "" : "s"}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label="Visitors" value={vis.length.toLocaleString()} sub={`${s.newV.length} new`} />
        <Stat label="Visits" value={s.visitsTotal.toLocaleString()} />
        <Stat label="Page views" value={s.views.toLocaleString()} />
        <Stat label="Avg time / visitor" value={mins(vis.length ? s.engaged / vis.length : 0)} />
        <Stat label="Known by name" value={s.known.length} sub={`${pct(s.known.length, vis.length)} of visitors`} />
        <Stat label="Catalog requests" value={s.newLeads.length} sub={`${s.newLeads.filter((r) => r.kind === "mail").length} mailed · ${s.newLeads.filter((r) => r.kind !== "mail").length} digital`} />
        <Stat label="Bulls saved" value={s.favs} sub={`${s.shares} lists shared · ${s.prints} printed`} />
        <Stat label="DVAuction clicks" value={s.dvClicks} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ChartCard title="Visitors and catalog requests by day" subtitle="Unique visitors per day; catalog requests and bulls saved underneath."
            csv={() => [["Date", "Visitors", "Page views", "Catalog requests", "Bulls saved"], ...s.chart.map(([d, x]) => [new Date(d * DAY).toISOString().slice(0, 10), String(x.visitors.size), String(x.views), String(x.leads), String(x.favs)])]}>
            {s.chart.length < 2 ? <Empty>Not enough days of data yet.</Empty> : (
              <LineChart height={260} yZero xFmt={(x) => new Date(x * DAY).toLocaleDateString(undefined, { month: "short", day: "numeric" })} series={[
                { key: "v", label: "Visitors", color: "#257de0", points: s.chart.map(([d, x]) => ({ x: d, y: x.visitors.size })) },
                { key: "l", label: "Catalog requests", color: "#f47230", points: s.chart.map(([d, x]) => ({ x: d, y: x.leads })) },
                { key: "f", label: "Bulls saved", color: "#00b894", points: s.chart.map(([d, x]) => ({ x: d, y: x.favs })) },
              ]} />
            )}
          </ChartCard>
        </div>
        <ChartCard title="Conversion funnel" subtitle={`Last ${days} days`}>
          {[["Visited the site", s.funnel.visitors.size], ["Looked at a bull", s.funnel.sawBull.size], ["Gave us their name", s.known.length], ["Saved a bull", s.funnel.favorited.size], ["Shared or printed a list", s.funnel.shared.size]].map(([l, n], i, arr) => (
            <div key={l as string} className="mb-2">
              <div className="flex justify-between text-sm"><span>{l}</span><span className="tabular-nums"><b>{n}</b> {i > 0 && <span className="text-xs text-stone-400">· {pct(n as number, arr[0][1] as number)}</span>}</span></div>
              <div className="mt-1 h-2 rounded-full bg-stone-100"><div className="h-2 rounded-full bg-stone-800" style={{ width: pct(n as number, (arr[0][1] as number) || 1) }} /></div>
            </div>
          ))}
        </ChartCard>
      </div>

      {/* Mailing queue */}
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="h2 flex items-center gap-2"><Mail className="h-5 w-5" /> Printed catalogs to mail ({unmailed.length})</h2><p className="text-sm text-stone-500">Check them off as they go out. The CSV is set up for a label mail merge (Avery 5160 in Word or Google Docs).</p></div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-1.5 text-sm text-stone-600"><input type="checkbox" checked={showMailed} onChange={(e) => setShowMailed(e.target.checked)} /> Show mailed</label>
            <button className="btn-ghost" onClick={exportLabels} disabled={!unmailed.length}><Download className="h-4 w-4" /> Labels CSV</button>
            <button className="btn" onClick={() => markMailed(unmailed.map((r) => r.id))} disabled={!unmailed.length}><Check className="h-4 w-4" /> Mark all mailed</button>
          </div>
        </div>
        {queue.length === 0 ? <p className="mt-3 text-sm text-stone-500">Nothing waiting. 👍</p> : (
          <table className="grid-t mt-3">
            <thead><tr><th>Name</th><th>Mailing address</th><th>Phone</th><th>Requested</th><th></th></tr></thead>
            <tbody>{queue.map((r) => (
              <tr key={r.id} className={r.mailed_at ? "opacity-50" : ""}>
                <td>{r.person_id ? <Link className="font-medium underline" href={`/people/${r.person_id}`}>{r.first_name} {r.last_name}</Link> : `${r.first_name} ${r.last_name}`}</td>
                <td className="text-sm">{r.address1}, {r.city}, {r.state} {r.zip}</td>
                <td className="text-sm">{r.phone}</td>
                <td className="text-sm text-stone-500">{ago(r.created_at)}</td>
                <td className="text-right">{r.mailed_at
                  ? <button className="text-xs text-stone-500 underline" onClick={() => markMailed([r.id], false)}>Mailed {ago(r.mailed_at)} · undo</button>
                  : <button className="btn-ghost !min-h-8 !px-3 !text-xs" onClick={() => markMailed([r.id])}>Mark mailed</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="h2">Save-the-date mailer · personal QR codes</h2>
            <p className="text-sm text-stone-500">Every card gets two QR codes unique to that person: one mails them a sale book with a single tap, one opens the bulls online. Either scan ties all their website activity to their name.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={makeCodes} disabled={mailerBusy}>{mailerBusy ? "Creating…" : "Create codes for the mailing list"}</button>
            <button className="btn" onClick={mailMerge} disabled={!mailer?.codes}><Download className="h-4 w-4" /> Mail-merge CSV</button>
          </div>
        </div>
        {mailer && (
          <div className="mt-3 grid grid-cols-3 gap-3 sm:max-w-xl">
            <Stat label="Cards with codes" value={mailer.codes.toLocaleString()} />
            <Stat label="Scanned" value={mailer.scans} sub={pct(mailer.scans, mailer.codes)} />
            <Stat label="Asked for a book" value={mailer.books} sub={pct(mailer.books, mailer.codes)} />
          </div>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Hot and warm prospects" subtitle="Ranked by website engagement. Hot = active in the last 2 weeks and engaged."
          csv={() => [["Name", "Interest", "Last visit", "Visits", "Favorites", "Catalogs"], ...people.map((p) => [`${p.people?.first_name} ${p.people?.last_name}`, p.interest, p.last_seen.slice(0, 10), String(p.visits), String(p.favorites), String(p.mailed + p.digital)])]}>
          {people.length === 0 ? <Empty>No one has given us their name on the website yet.</Empty> : (
            <table className="grid-t">
              <thead><tr><th>Name</th><th></th><th>Last visit</th><th className="text-right">Visits</th><th className="text-right">♥</th><th className="text-right">Time</th></tr></thead>
              <tbody>{people.filter((p) => p.interest !== "cold").slice(0, 25).map((p) => (
                <tr key={p.person_id}><td><Link className="font-medium underline" href={`/people/${p.person_id}`}>{p.people?.first_name} {p.people?.last_name}</Link></td><td><InterestChip level={p.interest} /></td>
                  <td className="text-sm text-stone-500">{ago(p.last_seen)}</td><td className="text-right tabular-nums">{p.visits}</td><td className="text-right tabular-nums">{p.favorites}</td><td className="text-right tabular-nums text-sm">{mins(p.engaged_seconds)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </ChartCard>

        <ChartCard title="Bulls drawing the most interest" subtitle="Favorites are people who have him saved right now. Only you see these counts."
          csv={() => [["Lot", "Name", "Favorites", "Brian picks", "Viewers", "Minutes looked"], ...s.bulls.map((b) => [b.l.lot_number, b.l.name ?? "", String(b.live?.favorites ?? 0), String(b.live?.brian_picks ?? 0), String(b.recent?.viewers.size ?? 0), String(Math.round((b.recent?.seconds ?? 0) / 60))])]}>
          <table className="grid-t">
            <thead><tr><th>Lot</th><th>Bull</th><th className="text-right">♥ Saved</th><th className="text-right">Viewers</th><th className="text-right">Time</th></tr></thead>
            <tbody>{s.bulls.slice(0, 20).map((b) => (
              <tr key={b.l.id}><td className="font-semibold tabular-nums">{b.l.lot_number}</td><td className="text-sm"><a className="underline" href={`${WEBSITE_URL}/bulls/${b.l.lot_number}`} target="_blank" rel="noreferrer">{b.l.name}</a> <span className="text-xs text-stone-400">{b.l.breed}</span></td>
                <td className="text-right tabular-nums font-semibold">{b.live?.favorites || ""}</td><td className="text-right tabular-nums">{b.recent?.viewers.size || ""}</td><td className="text-right text-sm tabular-nums">{b.recent?.seconds ? mins(b.recent.seconds) : ""}</td></tr>
            ))}</tbody>
          </table>
          <p className="mt-2 text-xs text-stone-500">Least-looked-at bulls: {s.bulls.slice(-8).map((b) => `Lot ${b.l.lot_number}`).join(", ")}. The website tags strong bulls with little attention as “Sleepers” to steer buyers toward them.</p>
        </ChartCard>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <ChartCard title="Where visitors come from">
          <ul className="space-y-1.5 text-sm">{s.sources.slice(0, 10).map(([k, n, known]) => <li key={k} className="flex justify-between gap-2"><span className="truncate">{k}</span><span className="shrink-0 tabular-nums"><b>{n}</b> <span className="text-xs text-stone-400">· {known} named</span></span></li>)}</ul>
        </ChartCard>
        <ChartCard title="Where they are">
          <ul className="space-y-1.5 text-sm">{s.geo.slice(0, 12).map(([k, n]) => <li key={k} className="flex justify-between"><span>{k}</span><b className="tabular-nums">{n}</b></li>)}</ul>
        </ChartCard>
        <ChartCard title="Most viewed pages">
          <ul className="space-y-1.5 text-sm">{s.pages.slice(0, 12).map(([k, p]) => <li key={k} className="flex justify-between gap-2"><span className="truncate font-mono text-xs">{k}</span><span className="shrink-0 tabular-nums"><b>{p.views}</b> <span className="text-xs text-stone-400">· {p.visitors.size} people</span></span></li>)}</ul>
        </ChartCard>
        <ChartCard title="What buyers say matters">
          {s.pri.size === 0 ? <Empty>No one has set priorities yet.</Empty> : (
            <ul className="space-y-1.5 text-sm">{[...s.pri.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => <li key={k} className="flex justify-between"><span className="capitalize">{k === "calving" ? "Calving ease" : k === "efficiency" ? "Feed efficiency" : k}</span><b className="tabular-nums">{n}</b></li>)}</ul>
          )}
          <div className="mt-3 border-t border-stone-100 pt-2 text-xs text-stone-500">Devices: {s.devices.map(([k, n]) => `${k} ${n}`).join(" · ")}</div>
        </ChartCard>
      </div>

      <ChartCard title="Recent visitors" subtitle={<>Everyone on the site lately. <Link className="underline" href="/visitors">Full visitor log →</Link></>}>
        <table className="grid-t">
          <thead><tr><th>Who</th><th>Where</th><th>Came from</th><th>Last seen</th><th className="text-right">Visits</th><th className="text-right">Time</th></tr></thead>
          <tbody>{[...vis].sort((a, b) => b.last_seen.localeCompare(a.last_seen)).slice(0, 25).map((v) => (
            <tr key={v.id}>
              <td>{v.person_id ? <Link className="font-medium underline" href={`/people/${v.person_id}`}>{names.get(v.person_id) ?? "Known visitor"}</Link> : <span className="text-stone-500">Anonymous {v.device?.toLowerCase()}</span>}</td>
              <td className="text-sm">{[v.city, v.region].filter(Boolean).join(", ") || "—"}</td><td className="text-sm">{source(v)}</td>
              <td className="text-sm text-stone-500">{ago(v.last_seen)}</td><td className="text-right tabular-nums">{v.visits}</td><td className="text-right text-sm tabular-nums">{mins(v.engaged_seconds)}</td>
            </tr>
          ))}</tbody>
        </table>
      </ChartCard>
    </div>
  );
}
