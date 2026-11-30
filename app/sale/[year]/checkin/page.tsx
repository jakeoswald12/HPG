"use client";
import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { useLive, useSaleEvent } from "@/lib/hooks";
import PersonPicker, { type PersonHit } from "@/components/PersonPicker";
import PersonForm, { draftFrom, emptyDraft, savePerson, type PersonDraft } from "@/components/PersonForm";

type Bidder = { id: string; number: number; channel: string; name_on_record: string | null; person_id: string | null; checked_in_at: string | null };

export default function CheckIn({ params }: { params: Promise<{ year: string }> }) {
  const year = Number(use(params).year);
  const { ev } = useSaleEvent(year);
  const [draft, setDraft] = useState<PersonDraft | null>(null);
  const [channel, setChannel] = useState("in_person");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ number: number; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [bidders, setBidders] = useState<Bidder[]>([]);
  const edits = useRef<PersonDraft | null>(null);
  const bc = useRef<BroadcastChannel | null>(null);
  useEffect(() => { bc.current = new BroadcastChannel("hpg-display"); return () => bc.current?.close(); }, []);
  const show = (payload: unknown) => bc.current?.postMessage(payload);

  useLive(["bidders"], async () => {
    if (!ev) return;
    const { data } = await supabase().from("bidders").select("id,number,channel,name_on_record,person_id,checked_in_at").eq("sale_event_id", ev.id).order("number", { ascending: false });
    setBidders(data ?? []);
  }, "checkin-" + (ev?.id ?? ""));

  function pick(p: PersonHit) {
    const d = draftFrom(p);
    setDraft(d); edits.current = d; setDone(null); setErr(null);
    const existing = bidders.find((b) => b.person_id === p.id);
    if (existing) setErr(`Already checked in as buyer #${existing.number}.`);
    show({ type: "person", draft: d });
  }

  async function checkIn() {
    if (!ev || !edits.current) return;
    const d = edits.current;
    if (!d.first_name.trim() && !d.last_name.trim() && !d.ranch.trim()) { setErr("Enter a name."); return; }
    setBusy(true); setErr(null);
    try {
      const { id, ranch_id } = await savePerson(d);
      const name = [d.first_name, d.last_name].join(" ").trim() || d.ranch;
      const { data, error } = await supabase().rpc("check_in", { p_event: ev.id, p_channel: channel, p_person: id, p_ranch: ranch_id, p_name: name });
      if (error) throw error;
      setDone({ number: data.number, name });
      show({ type: "number", number: data.number, name });
      setDraft(null); edits.current = null;
    } catch (e: unknown) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  if (!ev) return <div className="p-6">Loading the {year} sale…</div>;
  return (
    <div className="mx-auto w-full max-w-[1800px] grid gap-4 lg:grid-cols-[1fr_320px] px-4 md:px-5 py-6 md:py-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="h1">Check-in · {year}</h1>
          <div className="flex gap-2">
            <a className="btn-ghost" href="/display" target="_blank">Open customer screen</a>
            <Link className="btn-ghost" href={`/sale/${year}/clerk`}>Clerk →</Link>
          </div>
        </div>
        {done && (
          <div className="card border-green-600 bg-green-50 text-center">
            <div className="text-sm font-semibold uppercase text-green-800">Buyer number</div>
            <div className="text-7xl font-black">{done.number}</div>
            <div className="text-lg">{done.name}</div>
          </div>
        )}
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="h2">Find the buyer</h2>
            <button className="btn-ghost" onClick={() => { setDraft({ ...emptyDraft }); edits.current = { ...emptyDraft }; setDone(null); setErr(null); }}>+ New person</button>
          </div>
          <PersonPicker onPick={pick} autoFocus />
        </div>
        {draft && (
          <div className="card space-y-4">
            <h2 className="h2">{draft.id ? "Confirm their details" : "New person"}</h2>
            <PersonForm draft={draft} onChange={(d) => { edits.current = d; show({ type: "person", draft: d }); }} />
            <div className="flex flex-wrap items-center gap-3">
              <select className="input w-auto" value={channel} onChange={(e) => setChannel(e.target.value)}>
                <option value="in_person">In person (101+)</option>
                <option value="online">Online / DV Auction (501+)</option>
              </select>
              <button className="btn px-8 py-3 text-lg" onClick={checkIn} disabled={busy}>{busy ? "Checking in…" : "Check in & assign number"}</button>
              <button className="btn-ghost" onClick={() => { setDraft(null); show({ type: "clear" }); }}>Cancel</button>
            </div>
          </div>
        )}
        {err && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">{err}</div>}
      </div>
      <aside className="card h-fit">
        <h2 className="h2 mb-2">Checked in ({bidders.length})</h2>
        <ul className="max-h-[70vh] divide-y overflow-auto text-sm">
          {bidders.map((b) => (
            <li key={b.id} className="flex justify-between py-1.5"><span className="font-mono font-bold">{b.number}</span><span className="truncate pl-2 text-right">{b.name_on_record}</span></li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
