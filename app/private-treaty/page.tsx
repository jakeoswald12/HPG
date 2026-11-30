"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import PersonPicker, { type PersonHit } from "@/components/PersonPicker";
import Receipt from "@/components/Receipt";
import { priceLines, invoiceTotals } from "@/lib/pricing";
import { money, num } from "@/lib/format";

type Item = { lot_id?: string; label: string; price: string };

export default function PrivateTreaty() {
  const [buyer, setBuyer] = useState<PersonHit | null>(null);
  const [items, setItems] = useState<Item[]>([{ label: "", price: "" }]);
  const [unsold, setUnsold] = useState<{ id: string; lot_number: string; year: number; pass_bid: number | null }[]>([]);
  const [other, setOther] = useState(""); const [otherNote, setOtherNote] = useState("");
  const [paid, setPaid] = useState(""); const [checks, setChecks] = useState("");
  const [volume, setVolume] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [recent, setRecent] = useState<{ id: string; price: number; description: string | null; sale_buyers: { people: { first_name: string; last_name: string } | null }[] }[]>([]);
  const year = new Date().getFullYear();

  async function load() {
    const sb = supabase();
    const { data } = await sb.from("lots").select("id,lot_number,sale_events(year)").eq("outcome", "no_sale").order("lot_number");
    const { data: ptLots } = await sb.from("sales").select("description").eq("channel", "private_treaty");
    void ptLots;
    setUnsold(((data ?? []) as unknown as { id: string; lot_number: string; sale_events: { year: number } }[]).filter((l) => l.sale_events.year >= year - 1).map((l) => ({ id: l.id, lot_number: l.lot_number, year: l.sale_events.year, pass_bid: null })));
    const { data: r } = await sb.from("sales").select("id,price,description,sale_buyers(people(first_name,last_name))").eq("channel", "private_treaty").order("created_at", { ascending: false }).limit(15);
    setRecent((r ?? []) as never);
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const prices = items.filter((i) => num(i.price) > 0).map((i) => num(i.price));
  const lines = priceLines(prices, volume ? undefined : { volume_discount: { start_at: 999 } }).map((l, i) => ({ ...l, lot: items.filter((x) => num(x.price) > 0)[i].label }));
  const t = invoiceTotals({ lines, takeHomeBulls: 0, perBull: 0, otherDiscount: num(other), creditApplied: 0 });

  async function save() {
    if (!buyer || !lines.length) { setMsg("Pick a buyer and enter at least one price."); return; }
    const sb = supabase();
    let { data: ev } = await sb.from("sale_events").select("id").eq("year", year).eq("kind", "private_treaty").maybeSingle();
    if (!ev) ev = (await sb.from("sale_events").insert({ year, name: `${year} Private treaty`, kind: "private_treaty" }).select("id").single()).data;
    const ranch = buyer.person_ranch[0]?.ranches?.id ?? null;
    const { data: inv, error } = await sb.from("invoices").insert({
      sale_event_id: ev!.id, person_id: buyer.id, ranch_id: ranch, bill_to_name: `${buyer.first_name} ${buyer.last_name}`,
      subtotal: t.subtotal, volume_discount: t.volume, other_discount: num(other), other_discount_note: otherNote || null, total: t.total,
      amount_paid: num(paid), check_numbers: checks || null, status: num(paid) >= t.total - 0.5 ? "paid" : "open",
    }).select("id").single();
    if (error) { setMsg(error.message); return; }
    const used = items.filter((x) => num(x.price) > 0);
    for (let i = 0; i < used.length; i++) {
      const { data: s } = await sb.from("sales").insert({ sale_event_id: ev!.id, channel: "private_treaty", sold_on: new Date().toISOString().slice(0, 10), price: num(used[i].price),
        description: used[i].label, invoice_id: inv.id, purchase_seq: i + 1, volume_discount_pct: lines[i].pct, volume_discount: lines[i].discount }).select("id").single();
      if (s) await sb.from("sale_buyers").insert({ sale_id: s.id, person_id: buyer.id, share_pct: 100 });
    }
    setMsg("Saved. Print the receipt now if you need it.");
    load();
  }

  return (
    <div className="mx-auto w-full max-w-[1800px] grid gap-4 xl:grid-cols-[440px_1fr] px-4 md:px-5 py-6 md:py-8">
      <div className="no-print space-y-4">
        <h1 className="h1 hidden md:block">Private treaty sale</h1>
        <div className="card space-y-2">
          <label className="label">Buyer</label>
          {buyer ? <div className="flex justify-between"><b>{buyer.first_name} {buyer.last_name}</b><button className="text-sm underline" onClick={() => setBuyer(null)}>Change</button></div> : <PersonPicker onPick={setBuyer} />}
          <p className="text-xs text-stone-500">New buyer? Add them under People first.</p>
        </div>
        <div className="card space-y-2">
          <label className="label">Animals</label>
          {items.map((it, i) => (
            <div key={i} className="flex gap-2">
              <input className="input" list="unsold" placeholder="Lot #, tag or description" value={it.label} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
              <input className="input w-32" inputMode="decimal" placeholder="Price" value={it.price} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
            </div>
          ))}
          <datalist id="unsold">{unsold.map((u) => <option key={u.id} value={`Lot ${u.lot_number} (${u.year} sale, no sale)`} />)}</datalist>
          <button className="btn-ghost" onClick={() => setItems([...items, { label: "", price: "" }])}>+ Another animal</button>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={volume} onChange={(e) => setVolume(e.target.checked)} /> Apply sale-day volume discount</label>
          <div className="grid grid-cols-3 gap-2">
            <input className="input" placeholder="Other discount" value={other} onChange={(e) => setOther(e.target.value)} />
            <input className="input col-span-2" placeholder="Reason" value={otherNote} onChange={(e) => setOtherNote(e.target.value)} />
            <input className="input" placeholder="Paid" value={paid} onChange={(e) => setPaid(e.target.value)} />
            <input className="input col-span-2" placeholder="Check #" value={checks} onChange={(e) => setChecks(e.target.value)} />
          </div>
          <div className="flex gap-2"><button className="btn flex-1" onClick={save}>Save sale</button><button className="btn-ghost" onClick={() => window.print()}>Print</button></div>
          {msg && <p className="text-sm">{msg}</p>}
        </div>
        <div className="card">
          <h2 className="h2 mb-2">Recent private treaty sales</h2>
          {recent.map((r) => <div key={r.id} className="flex justify-between border-b py-1 text-sm"><span>{r.sale_buyers[0]?.people ? `${r.sale_buyers[0].people.first_name} ${r.sale_buyers[0].people.last_name}` : "—"} · {r.description}</span><span>{money(r.price)}</span></div>)}
        </div>
      </div>
      <div className="rounded-xl border bg-stone-100 p-4 print:border-0 print:bg-white print:p-0">
        <Receipt r={{ date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }), name: buyer ? `${buyer.first_name} ${buyer.last_name}` : "",
          ranch: buyer?.person_ranch[0]?.ranches?.name, phone: buyer?.contact_points.find((c) => c.kind === "phone")?.value, lines, subtotal: t.subtotal, takeHome: 0, takeHomeLabel: "",
          other: num(other), otherNote, credit: 0, total: t.total, paid: num(paid), checks }} />
      </div>
    </div>
  );
}
