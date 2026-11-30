"use client";
import { use, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { useLive, useSaleEvent } from "@/lib/hooks";
import { money, num } from "@/lib/format";

type Lot = { id: string; lot_number: string; sale_order: number | null; breed: string | null; consignor: string; outcome: string; pass_bid: number | null; notes: string | null };
type Sale = { id: string; lot_id: string; price: number; bidder_id: string | null; notes: string | null; sale_buyers: { person_id: string | null; ranch_id: string | null }[] };
type Bidder = { id: string; number: number; name_on_record: string | null; person_id: string | null; ranch_id: string | null };

export default function Clerk({ params }: { params: Promise<{ year: string }> }) {
  const year = Number(use(params).year);
  const { ev } = useSaleEvent(year);
  const [lots, setLots] = useState<Lot[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [bidders, setBidders] = useState<Bidder[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { buyer: string; price: string; outcome: string; note: string }>>({});
  const [saving, setSaving] = useState<Record<string, "saving" | "saved" | string>>({});
  const [filter, setFilter] = useState("");
  const [bulk, setBulk] = useState(false);

  useLive(["lots", "sales", "bidders", "sale_buyers"], async () => {
    if (!ev) return;
    const sb = supabase();
    const [l, s, b] = await Promise.all([
      sb.from("lots").select("*").eq("sale_event_id", ev.id),
      sb.from("sales").select("id,lot_id,price,bidder_id,notes,sale_buyers(person_id,ranch_id)").eq("sale_event_id", ev.id).not("lot_id", "is", null),
      sb.from("bidders").select("id,number,name_on_record,person_id,ranch_id").eq("sale_event_id", ev.id),
    ]);
    setLots(l.data ?? []); setSales(s.data ?? []); setBidders(b.data ?? []);
  }, "clerk-" + (ev?.id ?? ""));

  const byNumber = useMemo(() => new Map(bidders.map((b) => [b.number, b])), [bidders]);
  const byId = useMemo(() => new Map(bidders.map((b) => [b.id, b])), [bidders]);
  const saleByLot = useMemo(() => new Map(sales.map((s) => [s.lot_id, s])), [sales]);

  const rows = useMemo(() => {
    const sorted = [...lots].sort((a, b) => {
      if (a.sale_order != null && b.sale_order != null) return a.sale_order - b.sale_order;
      if (a.sale_order != null) return -1;
      if (b.sale_order != null) return 1;
      return (parseInt(a.lot_number) || 0) - (parseInt(b.lot_number) || 0);
    });
    return filter ? sorted.filter((l) => l.lot_number === filter.trim()) : sorted;
  }, [lots, filter]);

  function current(l: Lot) {
    const s = saleByLot.get(l.id);
    const buyerNums = s ? bidders.filter((b) => s.sale_buyers.some((x) => (x.person_id && x.person_id === b.person_id) || (!x.person_id && x.ranch_id && x.ranch_id === b.ranch_id))).map((b) => b.number) : [];
    const primary = s?.bidder_id ? byId.get(s.bidder_id)?.number : undefined;
    const nums = primary ? [primary, ...buyerNums.filter((n) => n !== primary)] : buyerNums;
    return drafts[l.id] ?? {
      buyer: nums.length ? nums.join("/") : "",
      price: s ? String(s.price) : l.pass_bid ? String(l.pass_bid) : "",
      outcome: l.outcome,
      note: s?.notes ?? l.notes ?? "",
    };
  }

  function edit(id: string, patch: Partial<{ buyer: string; price: string; outcome: string; note: string }>, l: Lot) {
    setDrafts((d) => ({ ...d, [id]: { ...current(l), ...patch } }));
  }

  async function save(l: Lot) {
    const d = drafts[l.id];
    if (!d || !ev) return;
    const sb = supabase();
    setSaving((s) => ({ ...s, [l.id]: "saving" }));
    try {
      const price = num(d.price);
      const nextOrder = l.sale_order ?? (Math.max(0, ...lots.map((x) => x.sale_order ?? 0)) + 1);
      const existing = saleByLot.get(l.id);
      if (d.outcome === "no_sale" || d.outcome === "scratched") {
        if (existing) await sb.from("sales").delete().eq("id", existing.id);
        await sb.from("lots").update({ outcome: d.outcome, pass_bid: price || null, notes: d.note || null, sale_order: d.outcome === "no_sale" ? nextOrder : l.sale_order }).eq("id", l.id);
      } else if (d.buyer.trim() && price > 0) {
        const nums = d.buyer.split(/[\/,&+ ]+/).map((x) => parseInt(x)).filter((n) => !Number.isNaN(n));
        const bs = nums.map((n) => byNumber.get(n));
        const missing = nums.filter((n, i) => !bs[i]);
        if (missing.length) throw new Error(`No buyer #${missing.join(", #")} checked in`);
        const payload = { sale_event_id: ev.id, lot_id: l.id, bidder_id: bs[0]!.id, price, channel: "auction", sold_on: ev.sale_date, rights: bs.length > 1 ? "share" : "full", notes: d.note || null };
        let saleId = existing?.id;
        if (saleId) {
          const { error } = await sb.from("sales").update(payload).eq("id", saleId);
          if (error) throw error;
        } else {
          const { data, error } = await sb.from("sales").insert(payload).select("id").single();
          if (error) throw error;
          saleId = data.id;
        }
        await sb.from("sale_buyers").delete().eq("sale_id", saleId);
        await sb.from("sale_buyers").insert(bs.map((b) => ({ sale_id: saleId, person_id: b!.person_id, ranch_id: b!.person_id ? null : b!.ranch_id, share_pct: Math.round(10000 / bs.length) / 100 })));
        await sb.from("lots").update({ outcome: "sold", pass_bid: null, sale_order: nextOrder }).eq("id", l.id);
      } else if (!d.buyer.trim() && !price) {
        if (existing) await sb.from("sales").delete().eq("id", existing.id);
        await sb.from("lots").update({ outcome: "pending", pass_bid: null, notes: d.note || null }).eq("id", l.id);
      } else {
        throw new Error("Enter both a buyer number and a price");
      }
      setDrafts((x) => { const n = { ...x }; delete n[l.id]; return n; });
      setSaving((s) => ({ ...s, [l.id]: "saved" }));
    } catch (e: unknown) {
      setSaving((s) => ({ ...s, [l.id]: e instanceof Error ? e.message : String(e) }));
    }
  }

  const sold = sales.reduce((a, s) => a + Number(s.price), 0);
  if (!ev) return <div className="p-6">Loading…</div>;
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Clerk · {year}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span><b>{sales.length}</b> sold · <b>{money(sold)}</b> · avg <b>{money(sales.length ? sold / sales.length : 0)}</b></span>
          <input className="input w-28" placeholder="Jump to lot" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <button className="btn-ghost" onClick={() => setBulk(!bulk)}>{lots.length ? "Add lots" : "Load catalog"}</button>
          <Link className="btn-ghost" href={`/sale/${year}/invoices`}>Invoices →</Link>
        </div>
      </div>
      {bulk && <BulkLots eventId={ev.id} existing={lots} onDone={() => setBulk(false)} />}
      <p className="text-sm text-stone-500">Type the buyer number and price, then press Enter. Rows save on their own and every laptop sees them right away. Split a bull with “132/200”. Sold lots move to the top in the order they sold, which sets each buyer&apos;s volume discount.</p>
      <div className="table-wrap">
        <table className="grid-t">
          <thead><tr><th>#</th><th>Lot</th><th>Breed</th><th>Owner</th><th className="w-28">Buyer #</th><th>Buyer</th><th className="w-32">Price</th><th>Result</th><th>Note</th><th></th></tr></thead>
          <tbody>
            {rows.map((l) => {
              const c = current(l);
              const nums = c.buyer.split(/[\/,&+ ]+/).map((x) => parseInt(x)).filter((n) => !Number.isNaN(n));
              const names = nums.map((n) => byNumber.get(n)?.name_on_record ?? `⚠ #${n} not checked in`).join(" & ");
              const st = saving[l.id];
              const dirty = !!drafts[l.id];
              return (
                <tr key={l.id} className={c.outcome === "sold" ? "" : c.outcome === "no_sale" ? "bg-amber-50" : ""}>
                  <td className="text-stone-400">{l.sale_order ?? ""}</td>
                  <td className="font-mono font-bold">{l.lot_number}</td>
                  <td className="text-xs">{l.breed}</td>
                  <td className="text-xs">{l.consignor !== "HPG" ? l.consignor : ""}</td>
                  <td><input className="input min-h-10 min-w-24 py-1 font-mono" value={c.buyer} inputMode="numeric"
                    onChange={(e) => edit(l.id, { buyer: e.target.value, outcome: "sold" }, l)}
                    onKeyDown={(e) => e.key === "Enter" && save(l)} onBlur={() => dirty && save(l)} /></td>
                  <td className={`text-sm ${names.includes("⚠") ? "text-red-700" : ""}`}>{names}</td>
                  <td><input className="input min-h-10 min-w-28 py-1 font-mono" value={c.price} inputMode="decimal"
                    onChange={(e) => edit(l.id, { price: e.target.value }, l)}
                    onKeyDown={(e) => e.key === "Enter" && save(l)} onBlur={() => dirty && save(l)} /></td>
                  <td>
                    <select className="input min-h-10 min-w-28 py-1 text-sm" value={c.outcome} onChange={(e) => { edit(l.id, { outcome: e.target.value }, l); }}>
                      <option value="pending">—</option><option value="sold">Sold</option><option value="no_sale">No sale</option><option value="scratched">Scratched</option>
                    </select>
                  </td>
                  <td><input className="input min-h-10 min-w-44 py-1 text-sm" value={c.note} onChange={(e) => edit(l.id, { note: e.target.value }, l)} onKeyDown={(e) => e.key === "Enter" && save(l)} /></td>
                  <td className="w-40 text-xs">
                    {dirty ? <button className="btn py-1" onClick={() => save(l)}>Save</button>
                      : st === "saved" ? <span className="text-green-700">Saved</span>
                      : st && st !== "saving" ? <span className="text-red-700">{st}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {lots.length === 0 && <p className="p-6 text-stone-500">No lots yet. Use “Load catalog” to add them.</p>}
      </div>
    </div>
  );
}

function BulkLots({ eventId, existing, onDone }: { eventId: string; existing: Lot[]; onDone: () => void }) {
  const [text, setText] = useState("");
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("");
  const [breed, setBreed] = useState("Angus");
  const [msg, setMsg] = useState("");
  const have = new Set(existing.map((l) => l.lot_number));
  async function add(rows: { lot_number: string; breed: string | null; consignor: string }[]) {
    const fresh = rows.filter((r) => r.lot_number && !have.has(r.lot_number));
    if (!fresh.length) { setMsg("Those lots are already loaded."); return; }
    const { error } = await supabase().from("lots").insert(fresh.map((r) => ({ ...r, sale_event_id: eventId })));
    setMsg(error ? error.message : `Added ${fresh.length} lots.`);
    if (!error) setTimeout(onDone, 800);
  }
  return (
    <div className="card grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <h3 className="font-semibold">Add a range</h3>
        <div className="flex gap-2">
          <input className="input" placeholder="From" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input className="input" placeholder="To" value={to} onChange={(e) => setTo(e.target.value)} />
          <select className="input" value={breed} onChange={(e) => setBreed(e.target.value)}><option>Angus</option><option>SimAngus</option><option>Female</option></select>
        </div>
        <button className="btn" onClick={() => {
          const a = parseInt(from), b = parseInt(to);
          if (!a || !b || b < a) { setMsg("Enter a valid range"); return; }
          add(Array.from({ length: b - a + 1 }, (_, i) => ({ lot_number: String(a + i), breed, consignor: "HPG" })));
        }}>Add lots {from}–{to || "?"}</button>
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">Or paste from the catalog</h3>
        <textarea className="input font-mono text-sm" rows={5} placeholder={"One lot per line: lot, breed, owner\n1, Angus\n124, SimAngus, Amstutz"} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" onClick={() => add(text.split("\n").map((line) => {
          const [lot, b, c] = line.split(/[,\t]/).map((x) => x?.trim());
          return { lot_number: lot, breed: b || null, consignor: c || "HPG" };
        }))}>Add pasted lots</button>
      </div>
      {msg && <p className="text-sm md:col-span-2">{msg}</p>}
    </div>
  );
}
