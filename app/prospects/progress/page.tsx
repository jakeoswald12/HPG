"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Part = { done: number; total: number; found?: number; lots?: number; label?: string; note?: string };
type Prog = { at: string; reports: Part; salebooks: Part; websites: Part; deep: Part; recent: { name: string; state: string | null; lookup_status: string; updated_at: string }[] };

const TASKS: { key: keyof Omit<Prog, "at" | "recent">; title: string; sub: (p: Part) => string }[] = [
  { key: "reports", title: "Sale reports", sub: (p) => `${(p.lots ?? 0).toLocaleString()} top lots with buyers${p.note ? ` · ${p.note}` : ""}` },
  { key: "salebooks", title: "Sale-book contacts", sub: (p) => `${(p.found ?? 0).toLocaleString()} with owner name, email and phone` },
  { key: "websites", title: "Ranch website lookups", sub: (p) => `${(p.found ?? 0).toLocaleString()} found · ${p.done ? Math.round(((p.found ?? 0) / p.done) * 100) : 0}% hit rate` },
  { key: "deep", title: "Ranches without a website", sub: (p) => `${(p.found ?? 0).toLocaleString()} found · ${p.done ? Math.round(((p.found ?? 0) / p.done) * 100) : 0}% hit rate · total grows as website lookups hand over` },
];

export default function Progress() {
  const [p, setP] = useState<Prog | null>(null);
  const [prev, setPrev] = useState<Prog | null>(null);
  const [err, setErr] = useState("");
  const [tick, setTick] = useState(30);

  async function load() {
    const { data, error } = await supabase().rpc("prospect_progress");
    if (error) { setErr(error.message); return; }
    setErr(""); setP((cur) => { setPrev(cur); return data as Prog; }); setTick(30);
  }
  // While this page is open it also re-merges the ranch list every 10 minutes, so newly pulled buyers join the lookup queue.
  useEffect(() => {
    const merge = () => supabase().rpc("refresh_breed_prospects_staff").then(() => load());
    const m = setInterval(merge, 600000);
    return () => clearInterval(m);
  }, []);
  useEffect(() => {
    load();
    const a = setInterval(load, 30000);
    const b = setInterval(() => setTick((t) => (t > 0 ? t - 1 : 0)), 1000);
    return () => { clearInterval(a); clearInterval(b); };
  }, []);

  const contacts = p ? (p.salebooks.found ?? 0) + (p.websites.found ?? 0) + (p.deep.found ?? 0) : 0;

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-4 px-4 md:px-5 py-6 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="h1">Prospect list progress</h1>
          <p className="text-sm text-stone-500">{p ? `Updated ${new Date(p.at).toLocaleTimeString()} · refreshing in ${tick}s` : "Loading…"}</p>
        </div>
        {p && <div className="text-right"><div className="text-3xl font-bold tabular-nums">{contacts.toLocaleString()}</div><div className="text-sm text-stone-500">ranches with contact details</div></div>}
      </div>
      {err && <div className="card text-sm text-red-700">{err}</div>}
      {p && TASKS.map((t, i) => {
        const x = p[t.key]; const pct = x.total ? Math.min(100, (x.done / x.total) * 100) : 0;
        const delta = prev ? x.done - prev[t.key].done : 0;
        return (
          <div key={t.key} className="card space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <div className="font-semibold"><span className="mr-2 text-stone-400">{i + 1}</span>{x.label ?? t.title}</div>
              <div className="whitespace-nowrap text-right"><span className="text-2xl font-bold tabular-nums">{pct.toFixed(0)}%</span></div>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full bg-brand-600 transition-all duration-700" style={{ width: `${pct}%` }} /></div>
            <div className="flex flex-wrap justify-between gap-x-4 text-sm text-stone-600">
              <span className="tabular-nums">{x.done.toLocaleString()} of {x.total.toLocaleString()}{delta > 0 ? <span className="ml-1 text-green-700">+{delta} in last 30s</span> : null}</span>
              <span>{t.sub(x)}</span>
            </div>
          </div>
        );
      })}
      {p && p.recent.length > 0 && (
        <div className="card">
          <div className="mb-2 font-semibold">Latest contacts found</div>
          <ul className="divide-y divide-stone-100 text-sm">
            {p.recent.map((r) => <li key={r.name + r.updated_at} className="flex justify-between gap-3 py-1.5"><span>{r.name}{r.state ? `, ${r.state}` : ""}</span><span className="whitespace-nowrap text-stone-500">{r.lookup_status === "found" ? "website" : "other source"} · {new Date(r.updated_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
