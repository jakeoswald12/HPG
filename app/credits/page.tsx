"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import PersonPicker, { type PersonHit } from "@/components/PersonPicker";
import { money, num } from "@/lib/format";
import { useSortable, SortTh } from "@/components/Sortable";

type C = { id: string; amount: number; reason: string | null; related_lot: string | null; status: string; name_on_record: string | null; notes: string | null; people: { id: string; first_name: string; last_name: string } | null };

export default function Credits() {
  const [rows, setRows] = useState<C[]>([]);
  const [show, setShow] = useState<"open" | "all">("open");
  const [who, setWho] = useState<PersonHit | null>(null);
  const [amt, setAmt] = useState(""); const [reason, setReason] = useState(""); const [lot, setLot] = useState("");
  async function load() {
    let q = supabase().from("credits").select("id,amount,reason,related_lot,status,name_on_record,notes,people(id,first_name,last_name)").order("created_at", { ascending: false });
    if (show === "open") q = q.eq("status", "open");
    setRows(((await q).data ?? []) as never);
  }
  useEffect(() => { load(); }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  const cs = useSortable(rows, { who: (c) => c.people ? `${c.people.last_name} ${c.people.first_name}` : c.name_on_record, amount: (c) => Number(c.amount), reason: (c) => c.reason, lot: (c) => c.related_lot, status: (c) => c.status });
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:py-8">
      <div className="flex items-center justify-between gap-3"><h1 className="h1 page-title">Credits</h1>
        <div className="flex gap-1"><button className={show === "open" ? "btn" : "btn-ghost"} onClick={() => setShow("open")}>Open</button><button className={show === "all" ? "btn" : "btn-ghost"} onClick={() => setShow("all")}>All</button></div></div>
      <p className="text-sm text-stone-600">Credits owed to customers, such as a bull that died or proved unsound, an open heifer, or a drawing prize. Open credits appear on the buyer&apos;s invoice at the next sale.</p>
      <div className="card grid gap-2 md:grid-cols-5">
        <div className="md:col-span-2">{who ? <div className="flex justify-between"><b>{who.first_name} {who.last_name}</b><button className="text-sm underline" onClick={() => setWho(null)}>Change</button></div> : <PersonPicker onPick={setWho} placeholder="Who is the credit for?" />}</div>
        <input className="input" placeholder="Amount" value={amt} onChange={(e) => setAmt(e.target.value)} />
        <input className="input" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex gap-2"><input className="input" placeholder="Lot" value={lot} onChange={(e) => setLot(e.target.value)} />
          <button className="btn" onClick={async () => { if (!who || !num(amt)) return; await supabase().from("credits").insert({ person_id: who.id, amount: num(amt), reason: reason || null, related_lot: lot || null }); setAmt(""); setReason(""); setLot(""); setWho(null); load(); }}>Add</button></div>
      </div>
      <div className="table-wrap">
        <table className="grid-t"><thead><tr>{([["who","Who"],["amount","Amount"],["reason","Reason"],["lot","Lot"],["status","Status"]] as const).map(([k,l]) => <SortTh key={k} k={k} sort={cs.sort} onSort={cs.toggle}>{l}</SortTh>)}<th></th></tr></thead>
          <tbody>{cs.sorted.map((c) => (
            <tr key={c.id}><td>{c.people ? <Link className="underline" href={`/people/${c.people.id}`}>{c.people.first_name} {c.people.last_name}</Link> : <span className="text-red-700">{c.name_on_record} (not matched)</span>}</td>
              <td className="tabular-nums">{money(c.amount)}</td><td className="wrap">{c.reason}</td><td>{c.related_lot}</td><td>{c.status}</td>
              <td>{c.status === "open" && <button className="btn-danger py-0.5" onClick={async () => { if (confirm("Void this credit?")) { await supabase().from("credits").update({ status: "void" }).eq("id", c.id); load(); } }}>Void</button>}</td></tr>))}</tbody></table>
      </div>
    </div>
  );
}
