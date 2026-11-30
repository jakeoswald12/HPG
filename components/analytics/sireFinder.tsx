"use client";
// Sire Finder: herd sires for sale across the country (catalog bulls at upcoming sales) and AI sires (semen from the studs),
// filtered by ranch, date, predicted price and EPDs, either as breed percentiles or as exact ranges.
import { useEffect, useMemo, useState } from "react";
import { BookOpen, Check, ChevronDown, Gavel, Save, Syringe, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { geneticsData, peek } from "@/lib/preload";
import { mean, priceDrivers } from "@/lib/genetics";
import { TRAIT, epd, fmt, type Eval } from "@/lib/traits";
import { money } from "@/lib/format";
import { SortTh, useSortable } from "@/components/Sortable";
import { SF_SHOW, SF_TRAITS, dirWord, emptyFilters, passesEpds, percentileTable, type Filters, type Offer, type Ranch, type Sale } from "@/lib/sireFinder";

type G = { animals: { eval: Eval | null }[]; sales: { year: number; price: number; channel: string; association: string | null; eval: Eval | null }[] };

export function KindBadge({ kind }: { kind: "pasture" | "ai" }) {
  return kind === "pasture"
    ? <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-stone-900 px-2 py-0.5 text-xs font-semibold text-white"><Gavel className="h-3 w-3" /> Sale bull</span>
    : <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900 ring-1 ring-sky-300"><Syringe className="h-3 w-3" /> AI sire</span>;
}

export function SireFinderBoard() {
  const [ranches, setRanches] = useState<Ranch[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [saved, setSaved] = useState<{ id: string; name: string; filters: Filters; created_at: string }[]>([]);
  const [g, setG] = useState<G | undefined>(() => peek<G>("genetics"));
  const [f, setF] = useState<Filters>(emptyFilters);
  const [saveName, setSaveName] = useState<string | null>(null);
  // Sale-book bulls come without EPD values; Angus Media's own search applies the EPD filters and returns who matches.
  const [match, setMatch] = useState<{ key: string; regs: Set<string> | null; error?: string } | null>(null);

  async function load() {
    const sb = supabase();
    const [r, s, o, ss] = await Promise.all([
      sb.from("sf_ranches").select("id,name,match_terms,top_rank,avg_bull_price,price_note").order("top_rank", { nullsFirst: false }),
      sb.from("sf_sales").select("id,ranch_id,name,start_date,end_date,city,state,book_url,bull_sale").gte("start_date", new Date().toISOString().slice(0, 10)).order("start_date").limit(3000),
      sb.from("sf_offers").select("id,kind,sale_id,ranch_id,stud,lot,name,reg_no,breed,birth_date,sire_name,mgs_name,eval,price,price_unit,url,notes,imported_at").limit(10000),
      sb.from("sf_searches").select("id,name,filters,created_at").order("created_at", { ascending: false }),
    ]);
    setRanches((r.data ?? []) as Ranch[]); setSales((s.data ?? []) as Sale[]); setOffers((o.data ?? []) as Offer[]); setSaved((ss.data ?? []) as never);
  }
  useEffect(() => { load(); geneticsData().then((d) => setG(d as unknown as G)); }, []);



  // Breed percentiles from AAA's own ranks on the herd data; price model from High Point's own auction results.
  const pct = useMemo(() => percentileTable((g?.animals ?? []).map((a) => a.eval)), [g]);
  const model = useMemo(() => {
    const auction = (g?.sales ?? []).filter((s) => s.channel === "auction" && s.association !== "ASA");
    const pd = priceDrivers(auction, ["CED", "BW", "WW", "YW", "Marb", "RE", "$M", "$B"]);
    return { pd, avg: mean(auction.map((s) => s.price)) };
  }, [g]);
  const epdQuery = useMemo(() => Object.entries(f.epds).filter(([, x]) => x.on && (f.mode === "pct" ? x.top < 100 : x.min !== "" || x.max !== ""))
    .map(([trait, x]) => ({ trait, mode: f.mode, top: x.top, min: x.min === "" ? null : Number(x.min), max: x.max === "" ? null : Number(x.max) })), [f.epds, f.mode]);
  const epdKey = JSON.stringify(epdQuery);
  const needsMatch = epdQuery.length > 0 && f.kind !== "ai" && offers.some((o) => o.kind === "pasture" && !o.eval);
  useEffect(() => {
    if (!needsMatch) return;
    setMatch({ key: epdKey, regs: null });
    const t = setTimeout(async () => {
      let regs: Set<string> = new Set(), error: string | undefined;
      try {
        const res = await fetch("/api/sire-finder/match", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ filters: epdQuery }) });
        const j = await res.json().catch(() => null);
        if (!res.ok || !j || !Array.isArray(j.regs)) error = j?.error ?? `answered ${res.status}`; else regs = new Set<string>(j.regs);
      } catch (e) { error = (e as Error).message; }
      setMatch((m) => (m?.key === epdKey ? { key: epdKey, regs, error } : m));
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epdKey, needsMatch]);
  const saleById = useMemo(() => new Map(sales.map((s) => [s.id, s])), [sales]);
  const ranchById = useMemo(() => new Map(ranches.map((r) => [r.id, r])), [ranches]);

  const priced = useMemo(() => offers.map((o) => {
    const sale = o.sale_id ? saleById.get(o.sale_id) : undefined;
    const ranch = ranchById.get(o.ranch_id ?? sale?.ranch_id ?? "");
    let est: number | null = null;
    if (o.kind === "pasture" && model.pd && Number.isFinite(model.avg) && o.eval) {
      const rel = model.pd.predict(o.eval) / model.avg;
      est = Math.round(((ranch?.avg_bull_price ?? model.avg) * Math.max(0.5, Math.min(2, rel))) / 250) * 250;
    } else if (o.kind === "pasture" && ranch?.avg_bull_price) est = ranch.avg_bull_price;
    // Who sells him: the ranch on the list, else the ranch named in the sale book.
    const seller = o.kind === "ai" ? o.stud ?? "" : ranch?.name ?? o.notes ?? sale?.name ?? "";
    return { o, sale, ranch, est, date: sale?.start_date ?? null, seller };
  }), [offers, saleById, ranchById, model]);

  const results = useMemo(() => priced.filter(({ o, sale, ranch, est, date, seller }) => {
    if (f.kind !== "all" && o.kind !== f.kind) return false;
    if (o.kind === "pasture") {
      if (f.ranches.length && !f.ranches.includes(seller)) return false;
      if (date && (date < f.from || date > f.to)) return false;
      if (!sale && f.from > new Date().toISOString().slice(0, 10)) return false;
      // Bulls without a price estimate stay in; a price filter only drops bulls it can actually price.
      if (f.priceMin !== "" && est != null && est < Number(f.priceMin)) return false;
      if (f.priceMax !== "" && est != null && est > Number(f.priceMax)) return false;
    }
    if (f.q) { const hay = `${o.name ?? ""} ${o.reg_no ?? ""} ${o.sire_name ?? ""} ${o.mgs_name ?? ""} ${o.stud ?? ""} ${ranch?.name ?? ""} ${sale?.name ?? ""}`.toLowerCase(); if (!f.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false; }
    if (o.kind === "pasture" && !o.eval && epdQuery.length) {
      if (match?.key !== epdKey || !match.regs) return false; // still checking: the table shows a "checking" note instead
      return !!(o.reg_no && match.regs.has(o.reg_no));
    }
    return passesEpds(o.eval, f, pct);
  }), [priced, f, pct, match, epdKey, epdQuery.length]);
  const checking = needsMatch && (match?.key !== epdKey || !match?.regs);
  const unpriced = f.priceMin !== "" || f.priceMax !== "" ? results.filter((r) => r.o.kind === "pasture" && r.est == null).length : 0;
  const sellers = useMemo(() => {
    const m = new Map<string, number>();
    ranches.forEach((r) => m.set(r.name, 0));
    priced.forEach((r) => r.o.kind === "pasture" && r.seller && m.set(r.seller, (m.get(r.seller) ?? 0) + 1));
    return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [priced, ranches]);

  type R = (typeof results)[number];
  const sortCols: Record<string, (r: R) => string | number | null> = { kind: (r) => r.o.kind, name: (r) => r.o.name ?? r.o.reg_no, src: (r) => r.ranch?.name ?? r.sale?.name ?? r.o.stud, date: (r) => r.date, price: (r) => r.est ?? r.o.price };
  SF_SHOW.forEach((k) => { sortCols[k] = (r) => { const v = epd(r.o.eval, k); return v == null ? null : (TRAIT[k]?.dir ?? 1) === -1 ? -v : v; }; });
  const ss = useSortable<R>(results, sortCols, { key: "date", dir: "asc" });

  const upcoming = useMemo(() => sales.filter((s) => {
    if (s.start_date < f.from || s.start_date > f.to) return false;
    const rn = ranchById.get(s.ranch_id ?? "")?.name;
    return f.ranches.length ? f.ranches.some((n) => n === rn || s.name.toLowerCase().includes(n.toLowerCase())) : !!s.ranch_id;
  }), [sales, f, ranchById]);
  const imported = useMemo(() => { const m = new Map<string, number>(); offers.forEach((o) => o.sale_id && m.set(o.sale_id, (m.get(o.sale_id) ?? 0) + 1)); return m; }, [offers]);
  const nPasture = offers.filter((o) => o.kind === "pasture").length, nAi = offers.length - nPasture;
  const activeEpds = Object.values(f.epds).filter((x) => x.on).length;

  async function saveSearch() {
    if (!saveName?.trim()) return;
    const { data: me } = await supabase().auth.getUser();
    await supabase().from("sf_searches").insert({ name: saveName.trim(), filters: f, created_by: me.user?.email ?? null });
    setSaveName(null); load();
  }
  // New matches for a saved search: bulls imported since it was saved that fit its type and EPD filters.
  const newSince = (s: { created_at: string; filters: Filters }) => { const sf = { ...emptyFilters(), ...s.filters }; return offers.filter((o) => o.imported_at > s.created_at && (sf.kind === "all" || o.kind === sf.kind) && passesEpds(o.eval, sf, pct)).length; };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white p-3 text-sm">
        <span><b>{nPasture}</b> sale bulls · <b>{nAi}</b> AI sires · <b>{sales.length}</b> Angus sales on the calendar <span className="text-xs text-stone-500">· updates itself every Saturday morning, after AAA&apos;s Friday EPD run</span></span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="card space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Filters</h3><button type="button" className="text-xs text-stone-500 underline" onClick={() => setF(emptyFilters())}>Clear</button></div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-stone-100 p-1 text-sm">
              {([["all", "Both"], ["pasture", "Sale bulls"], ["ai", "AI sires"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setF({ ...f, kind: k })} className={`rounded-md py-1.5 ${f.kind === k ? "bg-white font-semibold shadow-sm" : "text-stone-600"}`}>{l}</button>))}
            </div>
            <input className="input" placeholder="Search name, reg #, sire, ranch, stud" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            <div className={f.kind === "ai" ? "pointer-events-none opacity-40" : ""}>
              <label className="label">Ranches (sale bulls)</label>
              <RanchPicker options={sellers} value={f.ranches} onChange={(v) => setF({ ...f, ranches: v })} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div><label className="label">Sale from</label><input type="date" className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></div>
                <div><label className="label">to</label><input type="date" className="input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></div>
              </div>
              <label className="label mt-3">Predicted price</label>
              <div className="grid grid-cols-2 gap-2">
                <input className="input" inputMode="numeric" placeholder="Min $" value={f.priceMin} onChange={(e) => setF({ ...f, priceMin: e.target.value.replace(/[^0-9]/g, "") })} />
                <input className="input" inputMode="numeric" placeholder="Max $" value={f.priceMax} onChange={(e) => setF({ ...f, priceMax: e.target.value.replace(/[^0-9]/g, "") })} />
              </div>
            </div>
          </div>

          <div className="card space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-semibold">EPDs{activeEpds ? ` (${activeEpds})` : ""}</h3>
              <div className="flex rounded-lg bg-stone-100 p-0.5 text-xs">
                {([["pct", "Top % of breed"], ["range", "Ranges"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setF({ ...f, mode: k })} className={`rounded-md px-2 py-1 ${f.mode === k ? "bg-white font-semibold shadow-sm" : "text-stone-600"}`}>{l}</button>)}
              </div></div>
            <div className="space-y-1.5">
              {SF_TRAITS.map((k) => {
                const x = f.epds[k] ?? { on: false, top: 100, min: "", max: "" };
                const set = (p: Partial<typeof x>) => setF({ ...f, epds: { ...f.epds, [k]: { ...x, ...p } } });
                return (
                  <div key={k} className={`rounded-lg px-2 py-1.5 ${x.on ? "bg-stone-50" : ""}`}>
                    <label className="flex cursor-pointer items-center gap-2 text-sm" title={`${TRAIT[k]?.label}, ${dirWord(k)}`}>
                      <input type="checkbox" checked={x.on} onChange={(e) => set({ on: e.target.checked })} />
                      <b className="w-12">{k}</b><span className="truncate text-xs text-stone-500">{TRAIT[k]?.label}</span>
                      {x.on && f.mode === "pct" && <span className="ml-auto whitespace-nowrap text-xs font-semibold">{x.top >= 100 ? "any" : `top ${x.top}%`}</span>}
                    </label>
                    {x.on && (f.mode === "pct"
                      ? <input type="range" min={1} max={100} value={x.top} onChange={(e) => set({ top: Number(e.target.value) })} className="mt-1 w-full" aria-label={`${k} top percent`} />
                      : <div className="mt-1 grid grid-cols-2 gap-2"><input className="input !py-1 text-sm" inputMode="decimal" placeholder="min" value={x.min} onChange={(e) => set({ min: e.target.value })} /><input className="input !py-1 text-sm" inputMode="decimal" placeholder="max" value={x.max} onChange={(e) => set({ max: e.target.value })} /></div>)}
                  </div>);
              })}
            </div>
            <p className="text-xs text-stone-500">Top % uses AAA breed percentiles: the one in the catalog when it&apos;s there, otherwise read from AAA&apos;s ranks on the animals already loaded here.</p>
          </div>

          <div className="card space-y-2">
            <h3 className="font-semibold">Saved searches</h3>
            {saved.length === 0 && <p className="text-xs text-stone-500">Save a search to see how many new bulls match each time a catalog or AI list is imported.</p>}
            {saved.map((s) => { const n = newSince(s); return (
              <div key={s.id} className="flex items-center gap-2 text-sm">
                <button type="button" className="min-w-0 flex-1 truncate text-left underline" onClick={() => setF({ ...emptyFilters(), ...s.filters })}>{s.name}</button>
                {n > 0 && <span className="rounded-full bg-emerald-100 px-2 text-xs text-emerald-800">{n} new</span>}
                <button type="button" aria-label="Delete saved search" className="text-stone-400 hover:text-stone-700" onClick={async () => { await supabase().from("sf_searches").delete().eq("id", s.id); load(); }}><X className="h-4 w-4" /></button>
              </div>); })}
            {saveName == null
              ? <button type="button" className="btn-ghost inline-flex items-center gap-1.5 text-sm" onClick={() => setSaveName("")}><Save className="h-4 w-4" /> Save this search</button>
              : <div className="flex gap-2"><input autoFocus className="input" placeholder="Name it" value={saveName} onChange={(e) => setSaveName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveSearch()} /><button type="button" className="btn" onClick={saveSearch}>Save</button></div>}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="card overflow-x-auto">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold">{results.length} match{results.length === 1 ? "" : "es"}{checking && <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-stone-500"><span className="h-3 w-3 animate-spin rounded-full border-2 border-stone-300 border-t-stone-700" /> checking sale bulls against your EPD filters with Angus Media (about 10 seconds)…</span>}{unpriced > 0 && <span className="ml-2 text-xs font-normal text-stone-500">· {unpriced} sale bulls have no price estimate and are kept in</span>}{needsMatch && match?.error && <span className="ml-2 text-xs font-normal text-amber-700">sale-book EPD check failed: {match.error}</span>}</h3>
            </div>
            {offers.length === 0 ? (
              <div className="space-y-2 py-6 text-center text-sm text-stone-500">
                <p>Nothing loaded yet. The AI studs&apos; Angus lineups and the bulls in posted Angus sale books load every Saturday morning.</p>
              </div>
            ) : (
              <table className="grid-t">
                <thead><tr><SortTh k="kind" sort={ss.sort} onSort={ss.toggle}>Type</SortTh><SortTh k="name" sort={ss.sort} onSort={ss.toggle}>Bull</SortTh><SortTh k="src" sort={ss.sort} onSort={ss.toggle}>Ranch / stud</SortTh><SortTh k="date" sort={ss.sort} onSort={ss.toggle}>When</SortTh>
                  <SortTh k="price" sort={ss.sort} onSort={ss.toggle} right>Price</SortTh>{SF_SHOW.map((k) => <SortTh key={k} k={k} sort={ss.sort} onSort={ss.toggle} right>{k}</SortTh>)}<th></th></tr></thead>
                <tbody>{ss.sorted.slice(0, 500).map(({ o, sale, ranch, est }) => (
                  <tr key={o.id} className={o.kind === "ai" ? "bg-sky-50/40" : ""}>
                    <td><KindBadge kind={o.kind} /></td>
                    <td className="min-w-[12rem]"><div className="font-semibold">{o.name ?? o.reg_no}</div><div className="text-xs text-stone-500">{[o.reg_no && `Reg ${o.reg_no}`, o.sire_name && `by ${o.sire_name}`, o.lot && `Lot ${o.lot}`].filter(Boolean).join(" · ")}</div></td>
                    <td className="min-w-[10rem] text-sm">{o.kind === "ai" ? o.stud : ranch?.name ?? sale?.name ?? "—"}{sale && <div className="text-xs text-stone-500">{[sale.city, sale.state].filter(Boolean).join(", ")}</div>}</td>
                    <td className="whitespace-nowrap text-sm">{o.kind === "ai" ? "Semen available" : sale?.start_date ?? "—"}</td>
                    <td className="whitespace-nowrap text-right text-sm">{o.kind === "ai" ? (o.price != null ? `${money(o.price)}/straw` : "—") : est != null ? <span title={ranch?.avg_bull_price ? `Based on ${ranch.name}'s typical bull price, adjusted for EPDs` : "Based on High Point's own sale averages, adjusted for EPDs. Add this ranch's typical price on the ranch list for a better estimate."}>~{money(est)}{!ranch?.avg_bull_price && <sup className="text-stone-400">*</sup>}</span> : "—"}</td>
                    {!o.eval ? <td colSpan={SF_SHOW.length} className="text-center text-xs text-stone-400">EPDs in the sale book{epdQuery.length ? " · meets your EPD filters" : ""}</td> : SF_SHOW.map((k) => { const v = epd(o.eval, k), p = pct(o.eval, k); return <td key={k} className="whitespace-nowrap text-right font-mono text-xs">{fmt(k, v)}{p != null && <div className={`text-[10px] ${p <= 10 ? "font-bold text-emerald-700" : "text-stone-400"}`}>{p}%</div>}</td>; })}
                    <td className="whitespace-nowrap">{(o.url || sale?.book_url) && <a className="inline-flex items-center gap-1 text-xs underline" href={o.url ?? sale!.book_url!} target="_blank" rel="noreferrer"><BookOpen className="h-3.5 w-3.5" /> {o.kind === "ai" ? "Stud page" : "Sale book"}</a>}</td>
                  </tr>))}</tbody>
              </table>)}
            {results.length > 500 && <p className="mt-2 text-xs text-stone-500">Showing the first 500. Narrow the filters to see the rest.</p>}
            {results.some((r) => r.o.kind === "pasture") && <p className="mt-2 text-xs text-stone-500">Sale-book bulls are matched to your EPD filters by Angus Media&apos;s own search on this week&apos;s EPDs; open the sale book for the numbers. Predicted prices are a rough guide: a ranch&apos;s typical bull price (or High Point&apos;s, marked *) scaled by what buyers pay for these EPDs at High Point. Percentiles under each EPD are breed ranks; green is top 10%.</p>}
          </div>

          <div className="card overflow-x-auto">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">Upcoming sales{f.ranches.length ? " for the ranches picked" : " at ranches on the list"} ({upcoming.length})</h3><span className="text-xs text-stone-500">From the AAA sale calendar</span></div>
            {sales.length === 0 ? <p className="text-sm text-stone-500">The AAA sale calendar loads with the Saturday refresh.</p> : upcoming.length === 0 ? <p className="text-sm text-stone-500">No sales in this window.</p> : (
              <table className="grid-t"><thead><tr><th>Date</th><th>Sale</th><th>Where</th><th>Catalog</th></tr></thead>
                <tbody>{upcoming.slice(0, 200).map((s) => (
                  <tr key={s.id}><td className="whitespace-nowrap">{s.start_date}</td><td>{s.name}<div className="text-xs text-stone-500">{ranchById.get(s.ranch_id ?? "")?.name}</div></td><td className="whitespace-nowrap text-sm">{[s.city, s.state].filter(Boolean).join(", ")}</td>
                    <td className="whitespace-nowrap text-sm">{imported.get(s.id) ? <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5" /> {imported.get(s.id)} bulls loaded</span> : s.book_url ? <a className="underline" href={s.book_url} target="_blank" rel="noreferrer">Posted, not imported</a> : <span className="text-stone-400">Not posted yet</span>}</td></tr>))}</tbody></table>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function RanchPicker({ options, value, onChange }: { options: { name: string; n: number }[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const shown = options.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));
  const label = value.length === 0 ? "Any ranch" : value.length === 1 ? value[0] : `${value.length} ranches`;
  return (
    <div className="relative">
      <button type="button" className="input flex items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}><span className="truncate">{label}</span><ChevronDown className="h-4 w-4 shrink-0 text-stone-400" /></button>
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-stone-200 bg-white p-2 shadow-lg">
          <input autoFocus className="input mb-2 !py-1.5 text-sm" placeholder="Search ranches" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="mb-1 flex justify-between text-xs"><button type="button" className="underline" onClick={() => onChange([])}>Clear</button><button type="button" className="underline" onClick={() => setOpen(false)}>Done</button></div>
          <div className="max-h-72 overflow-auto">
            {shown.map((r) => (
              <label key={r.name} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-stone-50">
                <input type="checkbox" checked={value.includes(r.name)} onChange={(e) => onChange(e.target.checked ? [...value, r.name] : value.filter((x) => x !== r.name))} />
                <span className="min-w-0 flex-1 truncate">{r.name}</span><span className="text-xs text-stone-400">{r.n ? `${r.n} bulls` : "no catalog yet"}</span>
              </label>))}
          </div>
        </div>)}
    </div>
  );
}
