"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Papa from "papaparse";
import { supabase } from "@/lib/supabase/client";
import { autoMap, buildRows, type Mapping } from "@/lib/importAnimals";
import { TRAITS } from "@/lib/traits";

const FIELDS = ["", "reg_no", "name", "tattoo", "birth_date", "sex", "breed", "sire_reg", "sire_name", "dam_reg", "dam_name", "lot"];

export default function ImportAnimals() {
  const [headers, setHeaders] = useState<string[]>([]);
  const [data, setData] = useState<unknown[][]>([]);
  const [map, setMap] = useState<Mapping>({});
  const [asOf, setAsOf] = useState(new Date().toISOString().slice(0, 10));
  const [assoc, setAssoc] = useState("AAA");
  const [breed, setBreed] = useState("");
  const [saleYear, setSaleYear] = useState<string>("");
  const [years, setYears] = useState<number[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { supabase().from("sale_events").select("year").eq("kind", "auction").order("year", { ascending: false }).then(({ data }: { data: { year: number }[] | null }) => setYears((data ?? []).map((d) => d.year))); }, []);

  async function onFile(f: File) {
    setLog([]);
    let rows: unknown[][];
    if (/\.xlsx?$/i.test(f.name)) {
      const { readSheet } = await import("read-excel-file/browser");
      rows = (await readSheet(f)) as unknown as unknown[][];
    } else {
      rows = Papa.parse<string[]>(await f.text(), { skipEmptyLines: true }).data;
    }
    // header = first row with 3+ filled cells
    const hi = rows.findIndex((r) => r.filter((c) => c !== null && c !== "").length >= 3);
    const h = (rows[hi] ?? []).map((x) => String(x ?? ""));
    setHeaders(h); setData(rows.slice(hi + 1)); setMap(autoMap(h));
    const yr = f.name.match(/20\d\d/)?.[0]; if (yr && years.includes(Number(yr))) setSaleYear(yr);
  }

  const rowsOut = headers.length ? buildRows(headers, data, map, { association: assoc, breed: breed || undefined }) : [];
  const mappedTraits = Object.values(map).filter((m) => m.trait && m.kind === "epd").length;

  async function run() {
    setBusy(true); setLog([]);
    let tot = { new: 0, updated: 0, evaluations: 0, lots_linked: 0 };
    for (let i = 0; i < rowsOut.length; i += 200) {
      const { data, error } = await supabase().rpc("import_animals", { rows: rowsOut.slice(i, i + 200), p_as_of: asOf, p_source: assoc, p_sale_year: saleYear ? Number(saleYear) : null });
      if (error) { setLog((l) => [...l, "✗ " + error.message]); setBusy(false); return; }
      tot = { new: tot.new + data.new, updated: tot.updated + data.updated, evaluations: tot.evaluations + data.evaluations, lots_linked: tot.lots_linked + data.lots_linked };
      setLog([`${Math.min(i + 200, rowsOut.length)} of ${rowsOut.length} rows…`]);
    }
    setLog([`✓ ${tot.new} new animals, ${tot.updated} updated, ${tot.evaluations} EPD snapshots saved${saleYear ? `, ${tot.lots_linked} lots in the ${saleYear} sale linked` : ""}.`]);
    setBusy(false);
  }

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
      <h1 className="h1">Load AAA / catalog data</h1>
      <div className="card space-y-2 text-sm">
        <h2 className="h2">Where to get the file</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li><b>AAA Login</b> (angusonline.org): My Herd → Custom Animal Report → select all columns → Export to Excel. Do this for current bulls and the cow herd.</li>
          <li><b>Each year&apos;s sale book:</b> ask Angus Media (Pasture to Publish) for the lot list export with registration numbers and EPDs. Pick that sale&apos;s year below, and every lot gets linked to its bull, price and buyer.</li>
          <li><b>SimAngus:</b> export from the American Simmental Association (Herdbook) and set the association to ASA. Their EPDs aren&apos;t compared against Angus numbers.</li>
        </ol>
        <p className="text-stone-500">Re-load any time; each load is saved as a dated snapshot, so you can see how a bull&apos;s numbers changed.</p>
      </div>
      <div className="card grid gap-3 md:grid-cols-5">
        <div className="md:col-span-2"><label className="label">File (.xlsx or .csv)</label><input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} /></div>
        <div><label className="label">EPDs as of</label><input className="input" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} /></div>
        <div><label className="label">Association</label><select className="input" value={assoc} onChange={(e) => setAssoc(e.target.value)}><option>AAA</option><option>ASA</option></select></div>
        <div><label className="label">Link lots from sale</label><select className="input" value={saleYear} onChange={(e) => setSaleYear(e.target.value)}><option value="">— none —</option>{years.map((y) => <option key={y}>{y}</option>)}</select></div>
        <div><label className="label">Breed (if not in file)</label><select className="input" value={breed} onChange={(e) => setBreed(e.target.value)}><option value="">—</option><option>Angus</option><option>SimAngus</option></select></div>
      </div>
      {headers.length > 0 && (
        <div className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="h2">Check the columns</h2>
            <div className="text-sm">{rowsOut.length} animals · {mappedTraits} EPD columns recognized</div>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="grid-t"><thead><tr><th>Column in file</th><th>Example</th><th>Goes into</th></tr></thead>
              <tbody>{headers.map((h, i) => (
                <tr key={i}><td>{h}</td><td className="text-xs text-stone-500">{String(data[0]?.[i] ?? "")}</td>
                  <td><select className="input py-1 text-sm" value={map[i]?.field ? `f:${map[i].field}` : map[i]?.trait ? `${map[i].kind}:${map[i].trait}` : ""}
                    onChange={(e) => { const [k, v] = e.target.value.split(":"); setMap({ ...map, [i]: !k ? {} : k === "f" ? { field: v } : { trait: v, kind: k as never } }); }}>
                    <option value="">(skip)</option>
                    {FIELDS.slice(1).map((f) => <option key={f} value={`f:${f}`}>{f.replace("_", " ")}</option>)}
                    {TRAITS.map((t) => <option key={t.key} value={`epd:${t.key}`}>{t.key} EPD</option>)}
                    {TRAITS.map((t) => <option key={"a" + t.key} value={`acc:${t.key}`}>{t.key} accuracy</option>)}
                    {TRAITS.map((t) => <option key={"p" + t.key} value={`pct:${t.key}`}>{t.key} percentile</option>)}
                    <option value={`perf:${h}`}>Performance: {h}</option>
                  </select></td></tr>))}</tbody></table>
          </div>
          <button className="btn" disabled={busy || !rowsOut.length} onClick={run}>{busy ? "Loading…" : `Load ${rowsOut.length} animals`}</button>
          {log.map((l, i) => <p key={i} className="text-sm">{l}</p>)}
          {log[0]?.startsWith("✓") && <Link className="underline" href="/analytics?d=card">See the genetics analysis →</Link>}
        </div>
      )}
    </div>
  );
}
