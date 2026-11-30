"use client";
// Admin → App usage. Jake-only: how much Brian and Mindy actually use the app, on what, and which parts.
// Data comes from components/UsageTracker.tsx (sessions + page time) and Ask events. RLS lets only Jake read it.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { Segmented } from "@/components/DataTable";
import { ChartCard, Empty, Stat } from "@/components/viz/core";
import { LineChart } from "@/components/viz/LineChart";
import { APP_LABEL, pageLabel } from "@/lib/usage";

type Session = { id: string; email: string; day: string; started_at: string; last_seen: string; active_seconds: number; page_views: number; app: string | null; os: string | null };
type PageRow = { session_id: string; path: string; email: string; day: string; seconds: number; views: number };
type Ev = { email: string; day: string; at: string; kind: string; mode: string | null; ok: boolean | null };
type Staff = { email: string; name: string | null };

const DAY = 864e5;
const dayNum = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY);
const todayCentral = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const fmtMin = (sec: number) => { const m = sec / 60; return m < 1 && sec > 0 ? "<1 min" : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`; };
const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 120) return "just now"; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  return `${Math.round(s / 86400)} days ago`;
};
const COLORS = ["#9b1d2e", "#257de0", "#00b894", "#f2a600", "#6a4ce2"];
const JAKE = "jakeoswald12@gmail.com";

export default function UsageAnalytics() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [metric, setMetric] = useState<"min" | "opens" | "ask">("min");
  const [showMe, setShowMe] = useState(false);
  const [data, setData] = useState<{ s: Session[]; p: PageRow[]; e: Ev[]; staff: Staff[] } | null>(null);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const since = new Date(Date.now() - (Number(days) - 1) * DAY).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
      const all = async <T,>(table: string, cols: string) => {
        const out: T[] = [];
        for (let from = 0; from < 50000; from += 1000) {
          const { data } = await sb.from(table).select(cols).gte("day", since).range(from, from + 999);
          out.push(...((data ?? []) as T[])); if (!data || data.length < 1000) break;
        }
        return out;
      };
      const [s, p, e, staff] = await Promise.all([
        all<Session>("app_sessions", "id,email,day,started_at,last_seen,active_seconds,page_views,app,os"),
        all<PageRow>("app_page_time", "session_id,path,email,day,seconds,views"),
        all<Ev>("app_events", "email,day,at,kind,mode,ok"),
        sb.from("staff").select("email,name").then((r: { data: Staff[] | null }) => r.data ?? []),
      ]);
      setData({ s, p, e, staff });
    })();
  }, [days]);

  const v = useMemo(() => {
    if (!data) return null;
    const people = data.staff.filter((x) => showMe || x.email !== JAKE)
      .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email))
      .map((x, i) => ({ email: x.email, name: (x.name ?? x.email).split(" ")[0], color: COLORS[i % COLORS.length] }));
    const on = new Set(people.map((x) => x.email));
    // ignore sessions where nothing was actually done (opened and immediately left)
    const s = data.s.filter((x) => on.has(x.email) && (x.active_seconds > 0 || x.page_views > 1));
    const p = data.p.filter((x) => on.has(x.email));
    const e = data.e.filter((x) => on.has(x.email));
    const asks = e.filter((x) => x.kind === "ask");
    const end = dayNum(todayCentral()); const start = end - Number(days) + 1;
    const dayList = Array.from({ length: Number(days) }, (_, i) => start + i);
    const today = todayCentral();

    const per = people.map((pp) => {
      const ss = s.filter((x) => x.email === pp.email);
      const aa = asks.filter((x) => x.email === pp.email);
      const sec = ss.reduce((t, x) => t + x.active_seconds, 0);
      const daily = new Map<number, { min: number; opens: number; ask: number }>();
      dayList.forEach((d) => daily.set(d, { min: 0, opens: 0, ask: 0 }));
      ss.forEach((x) => { const r = daily.get(dayNum(x.day)); if (r) { r.min += x.active_seconds / 60; r.opens += 1; } });
      aa.forEach((x) => { const r = daily.get(dayNum(x.day)); if (r) r.ask += 1; });
      const tod = ss.filter((x) => x.day === today);
      const byApp = new Map<string, number>();
      ss.forEach((x) => byApp.set(x.app ?? "computer", (byApp.get(x.app ?? "computer") ?? 0) + x.active_seconds));
      const lastSeen = ss.reduce<string | null>((m, x) => (!m || x.last_seen > m ? x.last_seen : m), null);
      return {
        ...pp, sec, opens: ss.length, activeDays: new Set(ss.filter((x) => x.active_seconds > 0).map((x) => x.day)).size,
        todaySec: tod.reduce((t, x) => t + x.active_seconds, 0), todayOpens: tod.length, lastSeen, daily, byApp,
        asks: aa.length, voice: aa.filter((x) => x.mode === "voice").length, askFails: aa.filter((x) => x.ok === false).length,
        voiceMissed: e.filter((x) => x.email === pp.email && x.kind === "ask_voice_missed").length,
      };
    });

    const pages = new Map<string, { sec: number; views: number; by: Map<string, number> }>();
    p.forEach((x) => {
      const k = pageLabel(x.path);
      const r = pages.get(k) ?? { sec: 0, views: 0, by: new Map() };
      r.sec += x.seconds; r.views += x.views; r.by.set(x.email, (r.by.get(x.email) ?? 0) + x.seconds);
      pages.set(k, r);
    });
    const pageList = [...pages.entries()].sort((a, b) => b[1].sec - a[1].sec || b[1].views - a[1].views);
    const pageSecTotal = pageList.reduce((t, [, r]) => t + r.sec, 0);

    const appTotals = new Map<string, number>();
    s.forEach((x) => appTotals.set(x.app ?? "computer", (appTotals.get(x.app ?? "computer") ?? 0) + x.active_seconds));

    const sessPages = new Map<string, PageRow[]>();
    p.forEach((x) => sessPages.set(x.session_id, [...(sessPages.get(x.session_id) ?? []), x]));
    const recent = [...s].sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 25);

    // Hour of day (Central), by minutes
    const hours = Array.from({ length: 24 }, () => 0);
    s.forEach((x) => { const h = Number(new Date(x.started_at).toLocaleString("en-US", { timeZone: "America/Chicago", hour: "numeric", hour12: false })) % 24; hours[h] += x.active_seconds; });

    const totalSec = per.reduce((t, x) => t + x.sec, 0);
    const totalOpens = per.reduce((t, x) => t + x.opens, 0);
    return { people, per, dayList, pageList, pageSecTotal, appTotals, recent, sessPages, hours, totalSec, totalOpens, asks };
  }, [data, showMe, days]);

  if (!v) return <div className="card text-sm text-stone-500">Loading app usage…</div>;
  const n = Number(days);
  const series = v.per.map((pp) => ({
    key: pp.email, label: pp.name, color: pp.color,
    points: v.dayList.map((d) => ({ x: d, y: Math.round((pp.daily.get(d)?.[metric] ?? 0) * 10) / 10 })),
  }));
  const hasAny = v.totalOpens > 0;
  const maxHour = Math.max(1, ...v.hours);
  const appKeys = [...v.appTotals.keys()].sort((a, b) => (v.appTotals.get(b) ?? 0) - (v.appTotals.get(a) ?? 0));
  const APP_COLOR: Record<string, string> = { phone_app: "#9b1d2e", phone_browser: "#d46a78", tablet_app: "#5e101b", tablet: "#f5b5be", computer: "#78716c" };

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="h2">App usage</h2>
            <p className="text-sm text-stone-500">Only you can see this. Minutes count only while the app is on screen and being used (idle 2+ min isn&apos;t counted). An &quot;open&quot; is a visit after 30+ minutes away. Tracking started Nov 30, 2026.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-sm text-stone-600"><input type="checkbox" checked={showMe} onChange={(e) => setShowMe(e.target.checked)} /> Include me</label>
            <Segmented size="sm" value={days} onChange={setDays} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const} />
          </div>
        </div>

        {/* Per-person snapshot */}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {v.per.map((pp) => (
            <div key={pp.email} className="rounded-xl border border-stone-200 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: pp.color }} />{pp.name}</div>
                <div className="text-xs text-stone-500">{pp.lastSeen ? `Last in ${ago(pp.lastSeen)}` : "Not seen yet"}</div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div><div className="text-xl font-bold tabular-nums">{fmtMin(pp.todaySec)}</div><div className="text-xs text-stone-500">today · {pp.todayOpens} open{pp.todayOpens === 1 ? "" : "s"}</div></div>
                <div><div className="text-xl font-bold tabular-nums">{fmtMin(pp.sec / n)}</div><div className="text-xs text-stone-500">avg / day</div></div>
                <div><div className="text-xl font-bold tabular-nums">{pp.asks}</div><div className="text-xs text-stone-500">Ask questions · {pp.voice} by voice</div></div>
              </div>
              <div className="mt-3 text-xs text-stone-500">Used it {pp.activeDays} of {n} days · {pp.opens} opens · {fmtMin(pp.sec)} total</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="App opens" value={v.totalOpens} sub={`${(v.totalOpens / n).toFixed(1)} / day`} />
        <Stat label="Time in app" value={fmtMin(v.totalSec)} sub={`${fmtMin(v.totalSec / n)} / day`} />
        <Stat label="Avg per open" value={fmtMin(v.totalOpens ? v.totalSec / v.totalOpens : 0)} />
        <Stat label="Ask questions" value={v.asks.length} sub={`${v.asks.filter((x) => x.mode === "voice").length} voice · ${v.asks.filter((x) => x.mode !== "voice").length} typed`} />
        <Stat label="On phone" value={v.totalSec ? `${Math.round((([...v.appTotals].filter(([k]) => k !== "computer").reduce((t, [, s]) => t + s, 0)) / v.totalSec) * 100)}%` : "—"} sub="of minutes" />
        <Stat label="Pages used" value={v.pageList.length} sub={v.pageList[0] ? `Top: ${v.pageList[0][0]}` : undefined} />
      </div>

      <ChartCard title="Daily use" subtitle={metric === "min" ? "Active minutes per day" : metric === "opens" ? "App opens per day" : "Ask questions per day (voice + typed)"}
        actions={<Segmented size="sm" value={metric} onChange={setMetric} options={[["min", "Minutes"], ["opens", "Opens"], ["ask", "Voice"]] as const} />}
        csv={() => [["Date", ...v.per.flatMap((pp) => [`${pp.name} minutes`, `${pp.name} opens`, `${pp.name} ask`])],
          ...v.dayList.map((d) => [new Date(d * DAY).toISOString().slice(0, 10), ...v.per.flatMap((pp) => { const r = pp.daily.get(d)!; return [r.min.toFixed(1), String(r.opens), String(r.ask)]; })])]}>
        {!hasAny ? <Empty>No usage recorded yet. Data starts filling in as soon as Brian or Mindy open the app.</Empty> : (
          <LineChart height={260} yZero series={series} xFmt={(x) => new Date(x * DAY).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}
            yFmt={(y) => (metric === "min" ? `${Math.round(y)}m` : String(Math.round(y)))} />
        )}
      </ChartCard>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ChartCard title="Which parts they use" subtitle="Active time on each page, all selected people. Bars show share of total time.">
            {!v.pageList.length ? <Empty>No page time yet.</Empty> : (
              <div className="overflow-x-auto">
                <table className="grid-t">
                  <thead><tr><th>Page</th><th className="w-1/3">Share of time</th><th className="text-right">Total</th>{v.per.map((pp) => <th key={pp.email} className="text-right">{pp.name}</th>)}<th className="text-right">Visits</th></tr></thead>
                  <tbody>{v.pageList.map(([k, r]) => (
                    <tr key={k}>
                      <td className="font-medium">{k}</td>
                      <td><div className="h-2 rounded-full bg-stone-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${v.pageSecTotal ? (r.sec / v.pageSecTotal) * 100 : 0}%` }} /></div></td>
                      <td className="text-right tabular-nums">{fmtMin(r.sec)}</td>
                      {v.per.map((pp) => <td key={pp.email} className="text-right tabular-nums text-stone-600">{r.by.get(pp.email) ? fmtMin(r.by.get(pp.email)!) : "—"}</td>)}
                      <td className="text-right tabular-nums">{r.views}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </ChartCard>
        </div>
        <div className="space-y-4">
          <ChartCard title="Phone app vs browser vs computer" subtitle="Share of active minutes">
            {!v.totalSec ? <Empty>No data yet.</Empty> : (
              <div className="space-y-3">
                {v.per.filter((pp) => pp.sec > 0).map((pp) => (
                  <div key={pp.email}>
                    <div className="mb-1 text-sm font-medium">{pp.name}</div>
                    <div className="flex h-4 overflow-hidden rounded-full bg-stone-100">
                      {appKeys.map((k) => { const s = pp.byApp.get(k) ?? 0; return s ? <div key={k} title={`${APP_LABEL[k] ?? k}: ${fmtMin(s)}`} style={{ width: `${(s / pp.sec) * 100}%`, background: APP_COLOR[k] ?? "#a8a29e" }} /> : null; })}
                    </div>
                  </div>
                ))}
                <ul className="space-y-1 text-sm">{appKeys.map((k) => (
                  <li key={k} className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: APP_COLOR[k] ?? "#a8a29e" }} />{APP_LABEL[k] ?? k}</span>
                    <span className="tabular-nums text-stone-600">{fmtMin(v.appTotals.get(k) ?? 0)} · {Math.round(((v.appTotals.get(k) ?? 0) / v.totalSec) * 100)}%</span></li>
                ))}</ul>
              </div>
            )}
          </ChartCard>
          <ChartCard title="Time of day" subtitle="Minutes by hour the visit started (Central)">
            {!v.totalSec ? <Empty>No data yet.</Empty> : (
              <div>
                <div className="flex h-24 items-end gap-[2px]">
                  {v.hours.map((s, h) => <div key={h} title={`${h % 12 || 12}${h < 12 ? "am" : "pm"}: ${fmtMin(s)}`} className="flex-1 rounded-t bg-brand-600" style={{ height: `${(s / maxHour) * 100}%`, opacity: s ? 1 : 0.15, minHeight: 2 }} />)}
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-stone-500"><span>12am</span><span>6am</span><span>noon</span><span>6pm</span><span>11pm</span></div>
              </div>
            )}
          </ChartCard>
          <ChartCard title="Voice tool" subtitle="Questions and changes on the Voice tab">
            {!v.per.some((pp) => pp.asks || pp.voiceMissed) ? <Empty>No questions yet.</Empty> : (
              <table className="grid-t"><thead><tr><th>Who</th><th className="text-right">Voice</th><th className="text-right">Typed</th><th className="text-right">No answer</th><th className="text-right">Mic didn&apos;t catch it</th></tr></thead>
                <tbody>{v.per.map((pp) => <tr key={pp.email}><td>{pp.name}</td><td className="text-right tabular-nums">{pp.voice}</td><td className="text-right tabular-nums">{pp.asks - pp.voice}</td><td className="text-right tabular-nums">{pp.askFails}</td><td className="text-right tabular-nums">{pp.voiceMissed}</td></tr>)}</tbody>
              </table>
            )}
          </ChartCard>
        </div>
      </div>

      <ChartCard title="Recent visits" subtitle="Latest 25 app opens">
        {!v.recent.length ? <Empty>No visits yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="grid-t">
              <thead><tr><th>Who</th><th>When</th><th className="text-right">Time</th><th>On</th><th>Pages (most time first)</th></tr></thead>
              <tbody>{v.recent.map((x) => {
                const who = v.per.find((pp) => pp.email === x.email);
                const pg = (v.sessPages.get(x.id) ?? []).sort((a, b) => b.seconds - a.seconds).map((r) => pageLabel(r.path));
                return (
                  <tr key={x.id}>
                    <td><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: who?.color }} />{who?.name}</td>
                    <td className="whitespace-nowrap">{new Date(x.started_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" })}</td>
                    <td className="text-right tabular-nums">{fmtMin(x.active_seconds)}</td>
                    <td className="whitespace-nowrap text-stone-600">{APP_LABEL[x.app ?? ""] ?? x.app}{x.os ? ` · ${x.os}` : ""}</td>
                    <td className="text-stone-600">{[...new Set(pg)].join(", ")}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </ChartCard>
    </div>
  );
}
