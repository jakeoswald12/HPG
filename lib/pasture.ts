"use client";
import { supabase } from "@/lib/supabase/client";
import { invalidate, load, peek } from "@/lib/cache";
import turfArea from "@turf/area";
import turfIntersect from "@turf/intersect";
import turfDifference from "@turf/difference";
import turfUnion from "@turf/union";
import { feature, featureCollection } from "@turf/helpers";
import unkinkPolygon from "@turf/unkink-polygon";
import type { Feature, Geometry, LineString, MultiPolygon, Polygon } from "geojson";
import nearestPointOnLine from "@turf/nearest-point-on-line";
import lineSliceAlong from "@turf/line-slice-along";
import turfLength from "@turf/length";

/* Ground Brian owns or rents (land_tracts), the county parcels behind it (land_parcels),
   and the pastures he draws inside it (pastures). Animals point at a pasture (animals.pasture_id);
   every change is logged in pasture_moves, which is what the grazed-days numbers come from. */

export type Shape = Polygon | MultiPolygon;
export type Tenure = "owned" | "rented" | "previously_owned" | "previously_rented";
export type PastureUse = "pasture" | "timber" | "row_crop" | "lots" | "misc";

export type Tract = { id: string; name: string; tenure: Tenure; county: string | null; notes: string | null; source: string; shape: Shape | null; acres: number | null; sort_order: number };
export type Parcel = { id: string; tract_id: string; county: string | null; parcel_no: string | null; deed_holder: string | null; class: string | null; acres: number | null; shape: Shape | null };
export type Pasture = { id: string; tract_id: string; name: string; use: PastureUse; shape: Shape | null; acres: number | null; notes: string | null; sort_order: number };
export type PastureStats = {
  pasture_id: string; head: number; calves: number; cows: number; heifers: number; bulls: number; pairs: number;
  avg_age_mo: number | null; days_total: number; days_year: number; tracked_since: string | null; last_move: string | null;
};
export type Gate = { id: string; pasture_id: string; shape: LineString; name: string | null };
export type LandNote = { id: string; tract_id: string | null; pasture_id: string | null; body: string; created_by: string | null; created_at: string; updated_at: string };
export type LandData = { tracts: Tract[]; parcels: Parcel[]; pastures: Pasture[]; stats: Map<string, PastureStats>; gates: Gate[]; notes: LandNote[] };

export const USES: { key: PastureUse; label: string; hint: string }[] = [
  { key: "pasture", label: "Pasture", hint: "Cattle graze it" },
  { key: "timber", label: "Timber/Ponds", hint: "Not grazed" },
  { key: "row_crop", label: "Row crop", hint: "Not grazed" },
  { key: "lots", label: "Lots", hint: "Dry lots and pens" },
  { key: "misc", label: "Misc", hint: "Yard, buildings" },
];
export const TENURES: { key: Tenure; label: string }[] = [
  { key: "owned", label: "Owned" }, { key: "rented", label: "Rented" },
  { key: "previously_owned", label: "Previously owned" }, { key: "previously_rented", label: "Previously rented" },
];
export const tenureLabel = (t: string) => TENURES.find((x) => x.key === t)?.label ?? t;
/** Ground Brian has now (owned or rented), as opposed to ground he used to have. */
export const isCurrent = (t: { tenure: Tenure }) => t.tenure === "owned" || t.tenure === "rented";
export const usageLabel = (u: string) => USES.find((x) => x.key === u)?.label ?? u;

const KEY = "land";
async function loadLand(): Promise<LandData> {
  const sb = supabase();
  const [t, pa, p, s, g, n] = await Promise.all([
    sb.from("land_tracts").select("*").order("sort_order").order("name"),
    sb.from("land_parcels").select("*").order("parcel_no"),
    sb.from("pastures").select("*").order("sort_order").order("name"),
    sb.rpc("pasture_stats"),
    sb.from("gates").select("id,pasture_id,shape,name").order("created_at"),
    sb.from("land_notes").select("*").order("created_at", { ascending: false }),
  ]);
  if (t.error) throw t.error;
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    tracts: (t.data ?? []).map((x: Tract) => ({ ...x, acres: num(x.acres) })),
    parcels: (pa.data ?? []).map((x: Parcel) => ({ ...x, acres: num(x.acres) })),
    pastures: (p.data ?? []).map((x: Pasture) => ({ ...x, acres: num(x.acres) })),
    stats: new Map(((s.data ?? []) as PastureStats[]).map((x) => [x.pasture_id, x])),
    gates: (g.data ?? []) as Gate[],
    notes: (n.data ?? []) as LandNote[],
  };
}
export const landData = (force = false) => load<LandData>(KEY, loadLand, force);
export const peekLand = () => peek<LandData>(KEY);
export const reloadLand = () => { invalidate(KEY); return landData(true); };

/* ---------- Geometry ---------- */

const SQM_PER_ACRE = 4046.8564224;
export const acresOf = (g: Shape | null | undefined) => (g ? turfArea(feature(g)) / SQM_PER_ACRE : 0);
export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Tidy a hand-drawn shape: if its edges cross or double back, split it at the crossings and merge
    the pieces back into one clean shape. Returns null if nothing with area is left. */
export function cleanShape(g: Shape | null | undefined): Shape | null {
  if (!g) return null;
  try {
    const polys = g.type === "Polygon" ? [g] : g.coordinates.map((c) => ({ type: "Polygon", coordinates: c }) as Polygon);
    const pieces: Shape[] = [];
    for (const p of polys) for (const f of unkinkPolygon(feature(p) as never).features) if (turfArea(f) > 1) pieces.push(f.geometry as Shape);
    return unionAll(pieces);
  } catch { return g; }
}

/** Keep a drawn shape inside the farm's outline. */
export function clipTo(g: Shape, outline: Shape | null): Shape | null {
  if (!outline) return g;
  const r = turfIntersect(featureCollection([feature(g), feature(outline)]) as never) as Feature<Shape> | null;
  return r?.geometry ?? null;
}
export function unionAll(gs: Shape[]): Shape | null {
  if (!gs.length) return null;
  if (gs.length === 1) return gs[0];
  const r = turfUnion(featureCollection(gs.map((g) => feature(g))) as never) as Feature<Shape> | null;
  return r?.geometry ?? null;
}
function minus(g: Shape, cut: Shape | null): Shape | null {
  if (!cut) return g;
  const r = turfDifference(featureCollection([feature(g), feature(cut)]) as never) as Feature<Shape> | null;
  return r?.geometry ?? null;
}

/** Grazeable acres for every pasture on one piece of ground: its drawn area minus any
    timber or row-crop areas drawn inside it. Saves the ones that changed. */
export async function recomputeAcres(tractId: string, pastures: Pasture[]) {
  const mine = pastures.filter((p) => p.tract_id === tractId);
  const cut = unionAll(mine.filter((p) => p.use !== "pasture" && p.shape).map((p) => p.shape!));
  const sb = supabase();
  for (const p of mine) {
    if (!p.shape) continue;
    const a = round1(acresOf(p.use === "pasture" ? minus(p.shape, cut) : p.shape));
    if (a !== p.acres) await sb.from("pastures").update({ acres: a }).eq("id", p.id);
  }
}

/* ---------- County parcels (tap the map to look one up) ----------
   Iowa's statewide parcel file (University of Iowa, Nov 2017). Old, but the lines rarely move;
   owner names may be out of date, so it's shown as "on record in 2017". */
const STATE_PARCELS = "https://services3.arcgis.com/kd9gaiUExYqUbnoq/arcgis/rest/services/Iowa_Parcels_2017/FeatureServer/0/query";
export type CountyParcel = { key: string; county: string; parcel_no: string; deed_holder: string; class: string; acres: number; shape: Shape };

export async function parcelAt(lat: number, lng: number): Promise<CountyParcel | null> {
  const q = new URLSearchParams({
    geometry: `${lng},${lat}`, geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects",
    outFields: "COUNTYNAME,PARCELNUMB,PARCELCLAS,DEEDHOLDER", returnGeometry: "true", outSR: "4326", f: "geojson",
  });
  const r = await fetch(`${STATE_PARCELS}?${q}`);
  if (!r.ok) throw new Error("County parcel lookup didn't answer. Try again.");
  const j = await r.json() as { features?: Feature<Geometry, Record<string, string>>[] };
  const f = j.features?.[0];
  if (!f || (f.geometry.type !== "Polygon" && f.geometry.type !== "MultiPolygon")) return null;
  const p = f.properties;
  const shape = f.geometry as Shape;
  const county = titleCase(p.COUNTYNAME ?? "");
  return { key: `${county}|${p.PARCELNUMB}`, county, parcel_no: p.PARCELNUMB ?? "", deed_holder: (p.DEEDHOLDER ?? "").replace(/\s+/g, " ").trim(), class: titleCase(p.PARCELCLAS ?? ""), acres: round1(acresOf(shape)), shape };
}
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/* ---------- Saving ---------- */

export async function addTract(t: { name: string; tenure: Tenure; county?: string | null; acres?: number | null; shape?: Shape | null; source?: string; notes?: string | null; parcels?: CountyParcel[] }) {
  const sb = supabase();
  const acres = t.shape ? round1(acresOf(t.shape)) : t.acres ?? null;
  const { data, error } = await sb.from("land_tracts").insert({ name: t.name, tenure: t.tenure, county: t.county ?? null, acres, shape: t.shape ?? null, source: t.source ?? "manual", notes: t.notes ?? null }).select("id").single();
  if (error) throw error;
  if (t.parcels?.length) {
    const { error: e2 } = await sb.from("land_parcels").insert(t.parcels.map((p) => ({ tract_id: data.id, county: p.county, parcel_no: p.parcel_no, deed_holder: p.deed_holder, class: p.class, acres: p.acres, shape: p.shape, source: "Iowa statewide parcels 2017" })));
    if (e2) throw e2;
  }
  // Start with the whole piece as one pasture so animals can go on it right away; Brian splits it up later.
  await sb.from("pastures").insert({ tract_id: data.id, name: t.name, use: "pasture", shape: t.shape ?? null, acres });
  return data.id as string;
}

export async function updateTract(id: string, patch: Partial<Pick<Tract, "name" | "tenure" | "notes" | "acres" | "shape">>) {
  const { error } = await supabase().from("land_tracts").update(patch).eq("id", id);
  if (error) throw error;
}
export async function deleteTract(id: string) {
  const { error } = await supabase().from("land_tracts").delete().eq("id", id);
  if (error) throw error;
}

/** Save a newly drawn parcel. A farm starts as one pasture parcel covering the whole farm; once a real
    pasture parcel is drawn, that starting parcel is dropped (if nothing has ever grazed it), so its acres
    aren't counted twice. It's recognised by its outline covering the whole farm, whatever it's named. */
export async function addPasture(p: { tract_id: string; name: string; use: PastureUse; shape: Shape | null; acres?: number | null }, all: LandData) {
  const sb = supabase();
  const acres = p.shape ? round1(acresOf(p.shape)) : p.acres ?? null;
  const { data, error } = await sb.from("pastures").insert({ tract_id: p.tract_id, name: p.name, use: p.use, shape: p.shape, acres }).select("*").single();
  if (error) throw error;
  const tract = all.tracts.find((t) => t.id === p.tract_id);
  if (p.use === "pasture" && tract?.acres) {
    for (const x of all.pastures.filter((y) => y.tract_id === p.tract_id && y.use === "pasture")) {
      const drawn = x.shape ? acresOf(x.shape) : x.acres ?? 0;
      if (Math.abs(drawn - tract.acres) > Math.max(1, tract.acres * 0.02)) continue;
      const s = all.stats.get(x.id);
      if (!s || (s.head === 0 && s.calves === 0 && s.days_total === 0)) await sb.from("pastures").delete().eq("id", x.id);
    }
  }
  const fresh = (await sb.from("pastures").select("*").eq("tract_id", p.tract_id)).data as Pasture[] ?? [];
  await recomputeAcres(p.tract_id, fresh.map((x) => ({ ...x, acres: x.acres == null ? null : Number(x.acres) })));
  return data as Pasture;
}

/** Cut a hole in a parcel (e.g. a fenced-off pond) and save the piece as its own parcel. */
export async function cutOutParcel(parent: Pasture, cut: Shape, name: string, use: PastureUse) {
  if (!parent.shape) throw new Error("This parcel has no shape on the map to cut from.");
  const piece = clipTo(cut, parent.shape);
  if (!piece) throw new Error("Draw the area inside the parcel you're cutting from.");
  const rest = minus(parent.shape, piece);
  if (!rest || acresOf(rest) < 0.05) throw new Error("That would cut out the whole parcel.");
  const sb = supabase();
  const { data, error } = await sb.from("pastures").insert({ tract_id: parent.tract_id, name, use, shape: piece, acres: round1(acresOf(piece)) }).select("*").single();
  if (error) throw error;
  await updatePasture(parent, { shape: rest });
  return data as Pasture;
}

/* ---------- Gates ---------- */

export const GATE_M = 5; // how much of the edge a gate covers on the map (meters)
const SNAP_M = 60;      // a tap farther than this from the parcel's edge doesn't place a gate

/** Every edge of a parcel (outer edges and the edges of any holes) as separate lines. */
function edgesOf(g: Shape): LineString[] {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return polys.flatMap((rings) => rings.map((r) => ({ type: "LineString", coordinates: r }) as LineString));
}

/** Put a gate on the parcel's edge nearest to where Brian tapped. */
export async function addGate(parcel: Pasture, lat: number, lng: number): Promise<Gate> {
  if (!parcel.shape) throw new Error("This parcel has no shape on the map.");
  const pt = [lng, lat];
  let best: { line: LineString; at: number; dist: number } | null = null;
  for (const line of edgesOf(parcel.shape)) {
    const n = nearestPointOnLine(feature(line) as never, pt, { units: "meters" });
    const dist = Number(n.properties.dist), at = Number(n.properties.location);
    if (!best || dist < best.dist) best = { line, at, dist };
  }
  if (!best || best.dist > SNAP_M) throw new Error("Tap right on the parcel's edge to put a gate there.");
  const len = turfLength(feature(best.line) as never, { units: "meters" });
  const from = Math.max(0, Math.min(best.at - GATE_M / 2, len - GATE_M));
  const seg = lineSliceAlong(feature(best.line) as never, from, Math.min(len, from + GATE_M), { units: "meters" }).geometry as LineString;
  const { data, error } = await supabase().from("gates").insert({ pasture_id: parcel.id, shape: seg }).select("id,pasture_id,shape,name").single();
  if (error) throw error;
  return data as Gate;
}
/** A gate's line trimmed to GATE_M around its middle (gates saved earlier were drawn longer). */
export function gateLine(g: LineString): LineString {
  const len = turfLength(feature(g) as never, { units: "meters" });
  if (len <= GATE_M + 0.5) return g;
  return lineSliceAlong(feature(g) as never, (len - GATE_M) / 2, (len + GATE_M) / 2, { units: "meters" }).geometry as LineString;
}

export async function deleteGate(id: string) {
  const { error } = await supabase().from("gates").delete().eq("id", id);
  if (error) throw error;
}

/* ---------- Notes on a farm or a parcel ---------- */

export async function addLandNote(on: { tract_id?: string; pasture_id?: string }, body: string) {
  const sb = supabase();
  const { data: me } = await sb.auth.getUser();
  const { error } = await sb.from("land_notes").insert({ ...on, body: body.trim(), created_by: me.user?.email ?? null });
  if (error) throw error;
}
export async function updateLandNote(id: string, body: string) {
  const { error } = await supabase().from("land_notes").update({ body: body.trim() }).eq("id", id);
  if (error) throw error;
}
export async function deleteLandNote(id: string) {
  const { error } = await supabase().from("land_notes").delete().eq("id", id);
  if (error) throw error;
}

export async function updatePasture(p: Pasture, patch: Partial<Pick<Pasture, "name" | "use" | "shape" | "acres" | "notes">>) {
  const sb = supabase();
  const next = { ...patch };
  if (patch.shape) next.acres = round1(acresOf(patch.shape));
  const { error } = await sb.from("pastures").update(next).eq("id", p.id);
  if (error) throw error;
  if (patch.shape || patch.use) {
    const fresh = (await sb.from("pastures").select("*").eq("tract_id", p.tract_id)).data as Pasture[] ?? [];
    await recomputeAcres(p.tract_id, fresh.map((x) => ({ ...x, acres: x.acres == null ? null : Number(x.acres) })));
  }
}
export async function deletePasture(id: string) {
  const { error } = await supabase().from("pastures").delete().eq("id", id);
  if (error) throw error;
}

/** Move animals into a pasture (or off, with null) as of a date. Unweaned calves follow their mothers unless told not to. */
export async function moveAnimals(ids: string[], pastureId: string | null, on: string, withCalves = true): Promise<number> {
  const { data, error } = await supabase().rpc("move_animals", { p_ids: ids, p_pasture: pastureId, p_on: on, p_with_calves: withCalves });
  if (error) throw error;
  invalidate(KEY);
  return Number(data ?? 0);
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** "Bell Farm · West 80" */
export function pastureLabel(id: string | null | undefined, land: LandData | undefined) {
  if (!id || !land) return "";
  const p = land.pastures.find((x) => x.id === id);
  if (!p) return "";
  const t = land.tracts.find((x) => x.id === p.tract_id);
  const mine = land.pastures.filter((x) => x.tract_id === p.tract_id);
  return mine.length === 1 ? t?.name ?? p.name : `${t?.name ?? ""} · ${p.name}`;
}

/** The name to show for an area: a piece of ground that's still one area just goes by the ground's name. */
export function areaName(p: Pasture, land: LandData) {
  const mine = land.pastures.filter((x) => x.tract_id === p.tract_id);
  return mine.length === 1 ? land.tracts.find((t) => t.id === p.tract_id)?.name ?? p.name : p.name;
}

export const ageText = (mo: number | null | undefined) => {
  if (mo == null) return "—";
  const y = Math.floor(mo / 12), m = Math.round(mo % 12);
  return y ? `${y} yr${m ? ` ${m} mo` : ""}` : `${m} mo`;
};
