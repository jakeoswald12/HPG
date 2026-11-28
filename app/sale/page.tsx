"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { SaleEvent } from "@/lib/hooks";

export default function SaleIndex() {
  const [events, setEvents] = useState<SaleEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const nextYear = new Date().getMonth() >= 3 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  async function load() {
    const { data } = await supabase().from("sale_events").select("*").eq("kind", "auction").order("year", { ascending: false });
    setEvents(data ?? []);
  }
  useEffect(() => { load(); }, []);
  async function create() {
    setBusy(true);
    const date = prompt(`Sale date for ${nextYear} (YYYY-MM-DD)?`, `${nextYear}-02-27`);
    await supabase().from("sale_events").insert({ year: nextYear, name: `${nextYear} High Point Genetics Bull Sale`, kind: "auction", sale_date: date || null, location: "Osceola, IA" });
    await supabase().from("sale_events").insert({ year: nextYear, name: `${nextYear} Private treaty`, kind: "private_treaty" });
    setBusy(false); load();
  }
  const has = events.some((e) => e.year === nextYear);
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Sale day</h1>
        {!has && <button className="btn" onClick={create} disabled={busy}>Set up the {nextYear} sale</button>}
      </div>
      {events.map((e) => (
        <div key={e.id} className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">{e.name}</div>
            <div className="text-sm text-neutral-500">{e.sale_date ?? "Date not set"} · {e.location ?? "Osceola, IA"}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link className="btn-ghost" href={`/sale/${e.year}/checkin`}>1 · Check-in</Link>
            <Link className="btn-ghost" href={`/sale/${e.year}/clerk`}>2 · Clerk</Link>
            <Link className="btn" href={`/sale/${e.year}/invoices`}>3 · Invoices</Link>
          </div>
        </div>
      ))}
    </div>
  );
}
