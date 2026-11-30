// Live sources for Sire Finder. Each returns rows ready for sf_offers / sf_sales.
// AI studs: Select Sires, ABS, Genex and ST Genetics publish their Angus lineups (EPDs, percentiles, $/straw) on public pages.
// Sale bulls: Angus Media's sale-book search (pasturetopublish.com) lists every bull in a posted, searchable catalog.
import { TRAITS } from "@/lib/traits";

const UA = { "user-agent": "Mozilla/5.0 (High Point Genetics Sire Finder)", accept: "application/json, text/html;q=0.9" };
type Ev = { epd: Record<string, number>; acc: Record<string, number>; pct: Record<string, number> };
export type AiRow = { kind: "ai"; stud: string; name: string; reg_no: string | null; lot: string | null; breed: string; sire_name: string | null; mgs_name: string | null; birth_date: null; eval: Ev; price: number | null; price_unit: "straw"; url: string | null; notes: string | null };

// Every spelling the sources use for a trait → our key.
const KEY = new Map<string, string>();
for (const t of TRAITS) [t.key, ...(t.aliases ?? [])].forEach((a) => KEY.set(a.toUpperCase().replace(/[^A-Z$]/g, ""), t.key));
[["HPG", "HP"], ["REA", "RE"], ["UDDER", "UDDR"], ["DOC", "Doc"], ["MILK", "Milk"], ["MARB", "Marb"], ["FAT", "Fat"], ["ENDOLLAR", "$EN"], ["MDOLLAR", "$M"], ["WDOLLAR", "$W"], ["FDOLLAR", "$F"],
  ["GDOLLAR", "$G"], ["BDOLLAR", "$B"], ["CDOLLAR", "$C"], ["$BEPD", "$B"]].forEach(([a, k]) => KEY.set(a, k));
export const traitKey = (s: string) => KEY.get(s.toUpperCase().replace(/[^A-Z$]/g, "")) ?? null;
const num = (v: unknown) => { if (v == null || v === "") return null; const n = Number(String(v).replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : null; };
const clean = (s: unknown) => String(s ?? "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&#x27;/g, "'").replace(/\s+/g, " ").trim();
const ev = (): Ev => ({ epd: {}, acc: {}, pct: {} });

export async function selectSires(): Promise<AiRow[]> {
  const res = await fetch("https://selectsiresbeef.com/sire-search/?sire-search=true", { method: "POST", headers: { ...UA, "content-type": "application/x-www-form-urlencoded; charset=UTF-8" }, body: "breed=angus", cache: "no-store" });
  if (!res.ok) throw new Error(`Select Sires search answered ${res.status}`);
  const list = (await res.json()) as { shortName: string; name: string; registration: string; code: string; pedigree: Record<string, string>; epdTable: { epd: unknown[]; acc: unknown[]; pct: unknown[] } }[];
  // Column order of the epdTable arrays, as shown on their search page.
  const cols = ["CED", "BW", "WW", "YW", "RADG", "DMI", "YH", "SC", "DOC", "Claw", "Angle", "HS", "PAP", "HP", "CEM", "FL", "UDDR", "TEAT", "Milk", "MW", "MH", "$EN", "CW", "Marb", "RE", "Fat", "$AxH", "$AxJ", "$M", "$W", "$F", "$G", "$B", "$C"];
  // $/straw from their store (WooCommerce), keyed by NAAB code.
  const price = new Map<string, number>();
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`https://selectsiresbeef.com/wp-json/wc/store/v1/products?per_page=100&page=${page}`, { headers: UA, cache: "no-store" });
    if (!r.ok) break;
    const ps = (await r.json()) as { sku: string; prices: { price: string; currency_minor_unit: number } }[];
    ps.forEach((p) => { const v = num(p.prices?.price); if (p.sku && v) price.set(p.sku.toUpperCase(), v / 10 ** (p.prices.currency_minor_unit ?? 2)); });
    if (ps.length < 100) break;
  }
  return list.map((b) => {
    const e = ev();
    cols.forEach((c, i) => { const k = traitKey(c); if (!k) return; const v = num(b.epdTable?.epd?.[i]), a = num(b.epdTable?.acc?.[i]), p = num(b.epdTable?.pct?.[i]); if (v != null) e.epd[k] = v; if (a != null) e.acc[k] = a; if (p != null) e.pct[k] = p; });
    const href = b.name.match(/href="([^"]+)"/)?.[1]?.replace(/\\\//g, "/") ?? null;
    return { kind: "ai", stud: "Select Sires", name: clean(b.name) || b.shortName, reg_no: clean(b.registration) || null, lot: b.code, breed: "Angus", sire_name: b.pedigree?.sire ?? null,
      mgs_name: b.pedigree?.["maternal-grandsire"] ?? null, birth_date: null, eval: e, price: price.get(b.code?.toUpperCase()) ?? null, price_unit: "straw", url: href, notes: b.shortName || null } as AiRow;
  });
}

export async function abs(): Promise<AiRow[]> {
  const q = new URLSearchParams({ LanguageCode: "en", BreedCode: "AN", ProofCode: "USA", VisibilityCountryCode: "USA", LanguageCountryCode: "US", BreedTypeCode: "B", CountryLanguageId: "1" });
  const res = await fetch(`https://absbullsearch.absglobal.com/api/animal/all/grid/false?${q}`, { headers: UA, cache: "no-store" });
  if (!res.ok) throw new Error(`ABS bull search answered ${res.status}`);
  const list = (await res.json()) as Record<string, unknown>[];
  return list.map((b) => {
    const e = ev();
    for (const [k, v] of Object.entries(b)) {
      const m = k.match(/^(\$?[A-Za-z]+?)(EPD|ACC|Rank)?$/);
      if (!m) continue;
      const t = traitKey(m[1]); if (!t) continue;
      const n = num(v); if (n == null) continue;
      if (m[2] === "ACC") e.acc[t] = n; else if (m[2] === "Rank") e.pct[t] = n; else if (m[2] === "EPD" || m[1].startsWith("$")) e.epd[t] = n;
    }
    const code = String(b.NAAB ?? b.staticCode ?? "");
    return { kind: "ai", stud: "ABS", name: clean(b.RegName) || clean(b.ShortName), reg_no: clean(b.RegNum) || null, lot: code, breed: "Angus", sire_name: clean(b.SireRegName) || null, mgs_name: clean(b.MGSRegName) || null,
      birth_date: null, eval: e, price: num(b.FiftyUnitPrice), price_unit: "straw", url: `https://absbullsearch.absglobal.com/BullDetail?NAAB=${encodeURIComponent(code)}`, notes: num(b.FiftyUnitPrice) ? "ABS 50-unit price" : null } as AiRow;
  });
}

export async function genex(): Promise<AiRow[]> {
  const res = await fetch("https://catalog.genex.coop/api/v1/en-US/site/beef/list/AN/us", { headers: UA, cache: "no-store" });
  if (!res.ok) throw new Error(`Genex catalog answered ${res.status}`);
  const list = (await res.json()) as Record<string, unknown>[];
  return list.map((b) => {
    const e = ev();
    for (const [k, v] of Object.entries(b)) { const t = traitKey(k); const n = num(v); if (t && n != null && !/Grp|mkh/i.test(k)) e.epd[t] = n; }
    return { kind: "ai", stud: "Genex", name: clean(b.shortName), reg_no: null, lot: String(b.semenCode ?? ""), breed: "Angus", sire_name: null, mgs_name: null, birth_date: null, eval: e,
      price: num(b.price), price_unit: "straw", url: "https://catalog.genex.coop/us/beef/list/AN", notes: null } as AiRow;
  });
}

export async function stGenetics(): Promise<AiRow[]> {
  const res = await fetch("https://www.stgen.com/sire-directory/beef-proof.aspx?proof=anlist&code=angus&language=english&title=beef-cattle", { headers: UA, cache: "no-store" });
  if (!res.ok) throw new Error(`ST Genetics directory answered ${res.status}`);
  const html = await res.text();
  const tables = html.split(/<table/i).slice(1).map((t) => t.split(/<\/table>/i)[0]).sort((a, b) => b.length - a.length);
  const rows = (tables[0] ?? "").split(/<tr[\s>]/i).slice(1).map((r) => [...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((m) => clean(m[1])));
  const head = rows.find((r) => r.includes("CED")) ?? [];
  const idx = (n: string) => head.findIndex((h) => h.toLowerCase() === n.toLowerCase());
  const out: AiRow[] = [];
  for (const r of rows) {
    if (r === head || r.length < head.length - 2) continue;
    const code = r[idx("Naab Code")] ?? r[1], name = r[idx("Reg Name")] || r[idx("Short Name")];
    if (!name || !/AN/i.test(code ?? "")) continue;
    const e = ev();
    head.forEach((h, i) => { if (/acc/i.test(h)) return; const t = traitKey(h); const n = num(r[i]); if (t && n != null) e.epd[t] = n; });
    out.push({ kind: "ai", stud: "ST Genetics", name, reg_no: (r[idx("Reg No")] ?? "").replace(/^[A-Z]+0*/, "") || null, lot: code, breed: "Angus", sire_name: r[idx("Sire Name")] || null, mgs_name: null, birth_date: null, eval: e, price: null, price_unit: "straw",
      url: "https://www.stgen.com/sire-directory/beef-proof.aspx?proof=anlist&code=angus&language=english&title=beef-cattle", notes: null });
  }
  return out;
}

/* ---------- Angus sale books (pasturetopublish.com) ---------- */
const P2P = "https://api.pasturetopublish.com/api/masterlot";
const baseSearch = { slug: null, pageNumber: 1, pageSize: 5000, isEpdSearch: true, animalOrSireName: null, fromLotSequence: null, toLotSequence: null, epdParameters: [] as unknown[], sortOrder: 1, selectionTrait: 395,
  genders: [2], breed: 1, fromAgeRange: null, toAgeRange: null, pedigreeSymbols: [], others: [], groupResultsBySale: false, isSemenEmbryoDirectory: 0, zipCode: null, radius: null };
export type SaleLot = { lotNumber: string; regNumber: string; name: string; sireName: string | null; maternalGrandSire: string | null; dateOfBirth: string | null; bookSlug: string; bookName: string; ranchSlug: string; ranchName: string; saleDate: string | null; saleLocation: string | null; lotWebLink: string | null };

async function lotList(epdParameters: unknown[] = []) {
  const res = await fetch(`${P2P}/GetPublicLotList`, { method: "POST", headers: { ...UA, "content-type": "application/json" }, body: JSON.stringify({ ...baseSearch, epdParameters }), cache: "no-store" });
  if (!res.ok) throw new Error(`Angus sale book search answered ${res.status}`);
  const j = (await res.json()) as { success: boolean; result?: { records: SaleLot[]; total: number } };
  if (!j.success || !j.result) throw new Error("Angus sale book search returned no results");
  return j.result.records;
}
export const saleBookLots = () => lotList();

// Trait ids in the sale-book search, for matching on EPDs (the search filters on them; it doesn't return the values).
export const P2P_TRAIT: Record<string, number> = { $W: 112, $F: 116, $G: 120, $B: 132, $M: 392, $C: 395, CED: 11, BW: 16, WW: 21, YW: 26, RADG: 31, DMI: 36, YH: 41, SC: 46, Doc: 51, Claw: 384, Angle: 388, PAP: 414, HS: 639,
  HP: 57, CEM: 62, Milk: 67, MW: 76, MH: 81, $EN: 86, UDDR: 442, Teat: 444, FL: 724, CW: 91, Marb: 96, RE: 101, Fat: 106 };

/** Registration numbers of sale-book bulls that meet every EPD filter (value range or top-X% breed rank). */
export async function saleBookMatch(filters: { trait: string; mode: "pct" | "range"; top?: number; min?: number | null; max?: number | null }[]) {
  const pr = await fetch(`${P2P}/GetEPDAttributeSearchParameters?breeds=1`, { headers: UA, cache: "no-store" }).then((r) => r.json()).catch(() => null);
  const defs = new Map<number, { minEpdValue: number; maxEpdValue: number; epdParentName: string }>();
  (pr?.result?.epdParameters ?? []).forEach((g: { group: string; epds: { epdAttributeId: number; minEpdValue: number; maxEpdValue: number; epdParentName: string }[] }) => g.epds.forEach((e) => defs.set(e.epdAttributeId, e)));
  const params = filters.flatMap((f) => {
    const id = P2P_TRAIT[f.trait]; if (!id) return [];
    const d = defs.get(id) ?? { minEpdValue: -9999, maxEpdValue: 9999, epdParentName: "" };
    const rank = f.mode === "pct";
    return [{ search: true, rankSearch: rank, epdAttributeId: id, epdParentName: d.epdParentName, minEpdValue: rank ? d.minEpdValue : (f.min ?? d.minEpdValue), maxEpdValue: rank ? d.maxEpdValue : (f.max ?? d.maxEpdValue),
      minRankValue: 1, maxRankValue: rank ? Math.max(1, Math.min(100, f.top ?? 100)) : 100, defaultMinEpdValue: d.minEpdValue, defaultMaxEpdValue: d.maxEpdValue, defaultMinRankValue: 1, defaultMaxRankValue: 100 }];
  });
  const lots = await lotList(params);
  return lots.map((l) => l.regNumber).filter(Boolean);
}

export const toIso = (d: string | null | undefined) => {
  if (!d) return null;
  const us = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  const iso = d.match(/^(\d{4}-\d{2}-\d{2})/); return iso ? iso[1] : null;
};
