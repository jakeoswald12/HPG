"use client";
// Load bulls into Sire Finder: a sale catalog (Excel/CSV from an Angus sale book EPD search) or an AI stud's sire list,
// and keep the ranch list Sire Finder filters on.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { autoMap, buildRows } from "@/lib/importAnimals";
import { KindBadge } from "@/components/analytics/sireFinder";
import type { Ranch, Sale } from "@/lib/sireFinder";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9$#%/]+/g, " ").trim();
const EXTRA: [string, RegExp][] = [
  ["price", /^(price|semen price|price per straw|\$ ?\/ ?straw|straw price|cost|price \$)$/],
  ["mgs_name", /^(mgs|mgs name|maternal grandsire|mat grandsire)$/],
  ["stud", /^(stud|company|ai company|ai stud|marketed by)$/],
  ["seller", /^(sale|seller|ranch|breeder|consignor|event|sale name|sale book)$/],
  ["url", /^(url|link|web|website)$/],
];

export default function SireFinderImport() {
  const [ranches, setRanches] = useState<Ranch[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const load = async () => {
    const sb = supabase();
    const [r, s] = await Promise.all([
      sb.from("sf_ranches").select("id,name,match_terms,top_rank,avg_bull_price,price_note").order("name"),
      sb.from("sf_sales").select("id,ranch_id,name,start_date,end_date,city,state,book_url,bull_sale").gte("start_date", new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)).order("start_date").limit(3000),
    ]);
    setRanches((r.data ?? []) as Ranch[]); setSales((s.data ?? []) as Sale[]);
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 md:px-5 md:py-8">
      <Link href="/analytics?d=sirefinder" className="inline-flex items-center gap-1 text-sm text-stone-500 underline"><ArrowLeft className="h-4 w-4" /> Sire Finder</Link>
      <h1 className="h1">Load bulls into Sire Finder</h1>
      <Importer ranches={ranches} sales={sales} />
      <RanchList ranches={ranches} reload={load} />
    </div>
  );
}

function Importer({ ranches, sales }: { ranches: Ranch[]; sales: Sale[] }) {
  const [kind, setKind] = useState<"pasture" | "ai">("pasture");
  const [headers, setHeaders] = useState<string[]>([]);
  const [data, setData] = useState<unknown[][]>([]);
  const [fileName, setFileName] = useState("");
  const [saleId, setSaleId] = useState("");
  const [saleQ, setSaleQ] = useState("");
  const [stud, setStud] = useState("");
  const [log, setLog] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    setLog(null); setFileName(file.name);
    let rows: unknown[][];
    if (/\.xlsx?$/i.test(file.name)) { const { readSheet } = await import("read-excel-file/browser"); rows = (await readSheet(file)) as unknown as unknown[][]; }
    else rows = Papa.parse<string[]>(await file.text(), { skipEmptyLines: true }).data;
    const hi = rows.findIndex((r) => r.filter((c) => c !== null && c !== "").length >= 3);
    setHeaders((rows[hi] ?? []).map((x) => String(x ?? ""))); setData(rows.slice(hi + 1));
  }

  const extraIdx = useMemo(() => Object.fromEntries(EXTRA.map(([k, re]) => [k, headers.findIndex((h) => re.test(norm(h)))])), [headers]);
  const rows = useMemo(() => {
    if (!headers.length) return [];
    const map = autoMap(headers);
    for (const i of Object.values(extraIdx)) if (i >= 0) delete map[i];
    // One row at a time so each parsed bull stays paired with its raw cells (price, seller, stud columns).
    return data.map((raw) => ({ b: buildRows(headers, [raw], map, { association: "AAA" })[0], raw })).filter((x): x is { b: Record<string, unknown>; raw: unknown[] } => !!x.b);
  }, [headers, data, extraIdx]);
  const traits = useMemo(() => Object.values(autoMap(headers)).filter((m) => m.trait && m.kind === "epd").length, [headers]);

  // Match a seller/sale column to a calendar sale: ranch name terms first, then the sale name itself.
  const terms = useMemo(() => ranches.flatMap((r) => (r.match_terms.length ? r.match_terms : [r.name]).map((t) => ({ r, t: t.toLowerCase() }))).sort((a, b) => b.t.length - a.t.length), [ranches]);
  function saleFor(seller: string) {
    const s = seller.toLowerCase();
    if (!s) return null;
    const ranch = terms.find((x) => s.includes(x.t) || x.t.includes(s))?.r;
    const cands = sales.filter((x) => (ranch && x.ranch_id === ranch.id) || x.name.toLowerCase().includes(s) || s.includes(x.name.toLowerCase()));
    return cands.sort((a, b) => a.start_date.localeCompare(b.start_date)).find((x) => x.start_date >= new Date().toISOString().slice(0, 10)) ?? cands[0] ?? null;
  }
  const cell = (raw: unknown[], k: string) => { const i = extraIdx[k]; return i >= 0 && raw[i] != null ? String(raw[i]).trim() : ""; };
  const prepared = rows.map(({ b, raw }) => {
    const seller = cell(raw, "seller");
    const sale = kind === "pasture" ? (saleId ? sales.find((x) => x.id === saleId) ?? null : saleFor(seller)) : null;
    const price = Number(cell(raw, "price").replace(/[^0-9.]/g, ""));
    return {
      kind, sale_id: sale?.id ?? null, ranch_id: sale?.ranch_id ?? null, stud: kind === "ai" ? (cell(raw, "stud") || stud.trim() || null) : null,
      lot: (b.lot as string) ?? null, name: (b.name as string) ?? null, reg_no: (b.reg_no as string) ?? null, breed: (b.breed as string) ?? null,
      birth_date: (b.birth_date as string) ?? null, sire_name: (b.sire_name as string) ?? null, mgs_name: cell(raw, "mgs_name") || null,
      eval: b.eval ?? null, price: Number.isFinite(price) && price > 0 ? price : null, price_unit: kind === "ai" ? "straw" : "head", url: cell(raw, "url") || null,
      _seller: seller,
    };
  });
  const unmatched = kind === "pasture" ? prepared.filter((p) => !p.sale_id) : prepared.filter((p) => !p.stud);
  const saleHits = saleQ ? sales.filter((s) => `${s.name} ${s.city} ${s.state} ${s.start_date}`.toLowerCase().includes(saleQ.toLowerCase())).slice(0, 8) : [];

  async function run() {
    setBusy(true); setLog(null);
    const sb = supabase();
    const batch = `${new Date().toISOString().slice(0, 16)} ${fileName}`;
    const good = prepared.filter((p) => (kind === "pasture" ? p.sale_id : p.stud)).map((p) => { const { _seller: _drop, ...rest } = p; void _drop; return { ...rest, import_batch: batch }; });
    // Re-importing a catalog or stud list replaces what was there, so updated EPDs and withdrawn lots stay right.
    if (kind === "pasture") { const ids = [...new Set(good.map((p) => p.sale_id!))]; if (ids.length) await sb.from("sf_offers").delete().eq("kind", "pasture").in("sale_id", ids); }
    else { const st = [...new Set(good.map((p) => p.stud!))]; if (st.length) await sb.from("sf_offers").delete().eq("kind", "ai").in("stud", st); }
    let n = 0; let err = "";
    for (let i = 0; i < good.length; i += 300) {
      const { error } = await sb.from("sf_offers").insert(good.slice(i, i + 300));
      if (error) { err = error.message; break; } n += Math.min(300, good.length - i);
    }
    setLog(err ? `Stopped after ${n}: ${err}` : `Loaded ${n} ${kind === "ai" ? "AI sires" : "sale bulls"}${unmatched.length ? `. ${unmatched.length} rows skipped (no ${kind === "ai" ? "stud" : "sale"} matched).` : "."}`);
    setBusy(false);
  }

  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="h2 mr-auto">Import bulls</h2>
        <div className="flex gap-1 rounded-lg bg-stone-100 p-1 text-sm">
          <button type="button" onClick={() => setKind("pasture")} className={`rounded-md px-3 py-1.5 ${kind === "pasture" ? "bg-white shadow-sm" : ""}`}><KindBadge kind="pasture" /> from a sale catalog</button>
          <button type="button" onClick={() => setKind("ai")} className={`rounded-md px-3 py-1.5 ${kind === "ai" ? "bg-white shadow-sm" : ""}`}><KindBadge kind="ai" /> from a stud</button>
        </div>
      </div>
      {kind === "pasture" ? (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>Open <a className="underline" href="https://www.angus.org/angus-media/buyers/sale-books" target="_blank" rel="noreferrer">Angus sale books</a> and run an EPD search across all searchable sale books (or open one book).</li>
          <li>Download the results as Excel and drop the file below.</li>
          <li>If the file has a sale or seller column, each bull is matched to its sale on the calendar. If not, pick the sale.</li>
        </ol>
      ) : (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>Export or copy the stud&apos;s Angus sire list (Select Sires, ABS, Genex, ST, Origen…) with registration numbers and EPDs into a spreadsheet.</li>
          <li>Add a price column for $/straw if you have it. Drop the file below and name the stud.</li>
        </ol>
      )}
      <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {kind === "pasture" ? (
        <div className="relative max-w-xl">
          <label className="label">Sale (leave blank to match by the file&apos;s seller column)</label>
          {saleId ? <div className="flex items-center gap-2 text-sm"><b>{sales.find((s) => s.id === saleId)?.name}</b> · {sales.find((s) => s.id === saleId)?.start_date}<button type="button" className="underline" onClick={() => setSaleId("")}>change</button></div>
            : <><input className="input" placeholder="Search the sale calendar" value={saleQ} onChange={(e) => setSaleQ(e.target.value)} />
              {saleHits.length > 0 && <div className="absolute z-10 mt-1 w-full rounded-lg border bg-white shadow">{saleHits.map((s) => <button key={s.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-stone-50" onClick={() => { setSaleId(s.id); setSaleQ(""); }}>{s.start_date} · {s.name} <span className="text-stone-500">{[s.city, s.state].filter(Boolean).join(", ")}</span></button>)}</div>}</>}
          {sales.length === 0 && <p className="mt-1 text-xs text-amber-700">The sale calendar is empty. Refresh it from Sire Finder first.</p>}
        </div>
      ) : (
        <div className="max-w-sm"><label className="label">Stud</label><input className="input" placeholder="e.g. Select Sires" value={stud} onChange={(e) => setStud(e.target.value)} /></div>
      )}
      {headers.length > 0 && (
        <div className="space-y-2 rounded-lg bg-stone-50 p-3 text-sm">
          <div><b>{prepared.length}</b> bulls in {fileName} · {traits} EPD columns recognized{extraIdx.seller >= 0 && " · seller column found"}{extraIdx.price >= 0 && " · price column found"}</div>
          {unmatched.length > 0 && <div className="text-amber-800">{unmatched.length} without a {kind === "ai" ? "stud" : "matched sale"}{kind === "pasture" && unmatched.some((u) => u._seller) ? `, e.g. "${unmatched.find((u) => u._seller)!._seller}"` : ""}. {kind === "pasture" ? "Pick a sale above, or add the ranch to the list below with a matching name." : "Name the stud above."}</div>}
          {traits === 0 && <div className="text-amber-800">No EPD columns recognized. Column headers should read like CED, BW, WW, $M…</div>}
          <button type="button" className="btn" disabled={busy || prepared.length === unmatched.length} onClick={run}>{busy ? "Loading…" : `Load ${prepared.length - unmatched.length} bulls`}</button>
        </div>
      )}
      {log && <p className="text-sm">{log} <Link className="underline" href="/analytics?d=sirefinder">Open Sire Finder →</Link></p>}
    </div>
  );
}

function RanchList({ ranches, reload }: { ranches: Ranch[]; reload: () => void }) {
  const [rows, setRows] = useState<Ranch[]>([]);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [newName, setNewName] = useState("");
  useEffect(() => { setRows(ranches); setDirty(new Set()); }, [ranches]);
  const edit = (id: string, p: Partial<Ranch>) => { setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r))); setDirty(new Set(dirty).add(id)); };
  async function save() {
    const sb = supabase();
    for (const r of rows.filter((x) => dirty.has(x.id))) await sb.from("sf_ranches").update({ name: r.name, match_terms: r.match_terms, avg_bull_price: r.avg_bull_price, price_note: r.price_note }).eq("id", r.id);
    reload();
  }
  return (
    <div id="ranches" className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="h2">Ranch list</h2>{dirty.size > 0 && <button type="button" className="btn" onClick={save}>Save {dirty.size} change{dirty.size === 1 ? "" : "s"}</button>}</div>
      <p className="text-sm text-stone-600">A starter list of 50 well-known Angus seedstock programs, not an official ranking. Add or remove ranches freely. &ldquo;Matches&rdquo; are words that appear in the ranch&apos;s sale names on the AAA calendar. A typical bull price (from their sale reports) makes the predicted prices for that ranch much better. Refresh the sale calendar after editing matches.</p>
      <div className="overflow-x-auto">
        <table className="grid-t"><thead><tr><th>Ranch</th><th>Matches</th><th className="text-right">Typical bull price</th><th>Source / note</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><input className="input !py-1 text-sm" value={r.name} onChange={(e) => edit(r.id, { name: e.target.value })} /></td>
              <td><input className="input !py-1 text-sm" value={r.match_terms.join(", ")} onChange={(e) => edit(r.id, { match_terms: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} /></td>
              <td><input className="input !py-1 text-right text-sm" inputMode="numeric" placeholder="—" value={r.avg_bull_price ?? ""} onChange={(e) => edit(r.id, { avg_bull_price: e.target.value ? Number(e.target.value.replace(/[^0-9]/g, "")) : null })} /></td>
              <td><input className="input !py-1 text-sm" placeholder="e.g. 2026 sale report avg" value={r.price_note ?? ""} onChange={(e) => edit(r.id, { price_note: e.target.value || null })} /></td>
              <td><button type="button" aria-label={`Remove ${r.name}`} className="text-stone-400 hover:text-red-700" onClick={async () => { await supabase().from("sf_ranches").delete().eq("id", r.id); reload(); }}><Trash2 className="h-4 w-4" /></button></td>
            </tr>))}</tbody></table>
      </div>
      <div className="flex max-w-md gap-2">
        <input className="input" placeholder="Add a ranch" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button type="button" className="btn-ghost inline-flex items-center gap-1" disabled={!newName.trim()} onClick={async () => { await supabase().from("sf_ranches").insert({ name: newName.trim(), match_terms: [newName.trim().toLowerCase()], top_rank: null }); setNewName(""); reload(); }}><Plus className="h-4 w-4" /> Add</button>
      </div>
    </div>
  );
}
