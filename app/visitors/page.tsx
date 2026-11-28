"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { BookOpen, ChevronDown, Laptop, Smartphone, Tablet, UserRound } from "lucide-react";

type Visitor = {
  id: string; person_id: string | null; first_seen: string; last_seen: string; visits: number; page_views: number;
  city: string | null; region: string | null; country: string | null; device: string | null; first_referrer: string | null;
  people: { first_name: string | null; last_name: string | null } | null;
};
type Ev = { id: number; at: string; kind: string; path: string | null; title: string | null };

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24); if (d < 7) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};
const page = (e: Ev) => e.kind === "catalog" ? e.title ?? "Requested a sale book" : (e.title?.replace(/\s*[|–-]\s*High Point.*$/i, "") || e.path || "Page");
const where = (v: Visitor) => [v.city, v.region].filter(Boolean).join(", ") || v.country || "Unknown location";
const DeviceIcon = ({ d }: { d: string | null }) => d === "Phone" ? <Smartphone className="h-4 w-4" /> : d === "Tablet" ? <Tablet className="h-4 w-4" /> : <Laptop className="h-4 w-4" />;

export default function Visitors() {
  const [rows, setRows] = useState<Visitor[] | null>(null);
  const [days, setDays] = useState(30);
  const [show, setShow] = useState<"all" | "known">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [events, setEvents] = useState<Record<string, Ev[]>>({});
  const [requests, setRequests] = useState(0);

  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const sb = supabase();
      const { data } = await sb.from("site_visitors").select("*,people(first_name,last_name)").gte("last_seen", since).order("last_seen", { ascending: false }).limit(500);
      setRows((data ?? []) as Visitor[]);
      const { count } = await sb.from("catalog_requests").select("id", { count: "exact", head: true }).gte("created_at", since);
      setRequests(count ?? 0);
    })();
  }, [days]);

  const toggle = async (id: string) => {
    if (open === id) { setOpen(null); return; }
    setOpen(id);
    if (!events[id]) {
      const { data } = await supabase().from("site_events").select("id,at,kind,path,title").eq("visitor_id", id).order("at", { ascending: false }).limit(60);
      setEvents((e) => ({ ...e, [id]: (data ?? []) as Ev[] }));
    }
  };

  const shown = useMemo(() => (rows ?? []).filter((v) => show === "all" || v.person_id), [rows, show]);
  const known = (rows ?? []).filter((v) => v.person_id).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">Website visitors</h1>
          <p className="mt-1 text-sm text-stone-500">Who&apos;s been looking at highpointbulls.com. People are named once they&apos;ve asked for a sale book on that browser.</p>
        </div>
        <select className="input w-auto min-w-40" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Time range">
          <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last year</option>
        </select>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[["Visitors", rows?.length ?? "—"], ["Known people", rows ? known : "—"], ["Sale book requests", requests]].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-white px-5 py-4 ring-1 ring-stone-200/70">
            <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">{k}</div>
            <div className="mt-1 text-2xl font-bold tracking-tight">{v}</div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <button className={`chip ${show === "all" ? "chip-on" : ""}`} onClick={() => setShow("all")}>Everyone</button>
        <button className={`chip ${show === "known" ? "chip-on" : ""}`} onClick={() => setShow("known")}>Known people only</button>
      </div>

      {!rows ? <div className="card text-sm text-stone-500">Loading…</div> : !shown.length ? (
        <div className="card space-y-1 text-sm text-stone-600">
          <p className="font-semibold text-stone-800">No visits yet in this time range.</p>
          <p>Visits show up here once the tracking code is on highpointbulls.com.</p>
        </div>
      ) : (
        <div className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          {shown.map((v) => {
            const name = v.person_id ? `${v.people?.first_name ?? ""} ${v.people?.last_name ?? ""}`.trim() || "Known person" : null;
            return (
              <div key={v.id}>
                <button onClick={() => toggle(v.id)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition hover:bg-stone-50">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${name ? "bg-brand-50 text-brand-700" : "bg-stone-100 text-stone-400"}`}><UserRound className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{name ?? `Visitor from ${where(v)}`}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-sm text-stone-500">
                      {name && <span>{where(v)}</span>}
                      <span className="inline-flex items-center gap-1"><DeviceIcon d={v.device} />{v.device ?? "Computer"}</span>
                      <span>· {v.visits} visit{v.visits === 1 ? "" : "s"}, {v.page_views} page{v.page_views === 1 ? "" : "s"}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-sm text-stone-500">{ago(v.last_seen)}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-stone-400 transition ${open === v.id ? "rotate-180" : ""}`} />
                </button>
                {open === v.id && (
                  <div className="space-y-3 bg-stone-50/60 px-4 pb-4 pl-[72px] pt-1">
                    {v.person_id && <Link className="btn-ghost min-h-9 px-3 text-sm" href={`/people/${v.person_id}`}>Open {name}&apos;s record</Link>}
                    <div className="text-xs text-stone-500">First visit {new Date(v.first_seen).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}{v.first_referrer ? ` · came from ${v.first_referrer.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}` : ""}</div>
                    <ol className="space-y-1.5">
                      {(events[v.id] ?? []).map((e) => (
                        <li key={e.id} className="flex items-baseline gap-3 text-sm">
                          <span className="w-24 shrink-0 text-xs text-stone-400">{ago(e.at)}</span>
                          <span className={e.kind === "catalog" ? "inline-flex items-center gap-1.5 font-semibold text-brand-700" : "text-stone-700"}>{e.kind === "catalog" && <BookOpen className="h-4 w-4" />}{page(e)}</span>
                        </li>
                      ))}
                      {!events[v.id] && <li className="text-sm text-stone-400">Loading…</li>}
                    </ol>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
