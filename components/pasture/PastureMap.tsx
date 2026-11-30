"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import pointOnFeature from "@turf/point-on-feature";
import { feature } from "@turf/helpers";
import { cleanShape, gateLine, type CountyParcel, type LandData, type Shape } from "@/lib/pasture";

/* The map on the Pasture tab. Aerial photo (or USGS topo) underneath; Brian's ground outlined
   (yellow = owned, blue dashed = rented); pastures filled by use. Extra layers: soil types (USDA),
   ponds & streams (USGS), and county parcel lines (Regrid). Also does the drawing and editing. */

export type Sel = { kind: "tract" | "pasture"; id: string } | null;
export type Mode = "view" | "pick" | "draw" | "edit";
export type EditApi = { shape: () => Shape | null };

const COLORS = { owned: "#facc15", rented: "#38bdf8", former: "#d6d3d1", pasture: "#22c55e", timber: "#78716c", row_crop: "#78716c", lots: "#78716c", misc: "#78716c", picked: "#e879f9" };

export default function PastureMap({ land, sel, onSelect, mode, picked, draft, onPick, onDrawn, onGateClick, edit, editApi, focus }: {
  land: LandData; sel: Sel; onSelect: (s: Sel, direct?: boolean) => void; mode: Mode;
  picked?: CountyParcel[]; draft?: Shape | null; onPick?: (lat: number, lng: number) => void; onDrawn?: (g: Shape) => void; onGateClick?: (id: string) => void;
  edit?: Sel; editApi?: (api: EditApi | null) => void; focus?: Sel | "all";
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const shapes = useRef<L.FeatureGroup | null>(null);
  const pickLayer = useRef<L.FeatureGroup | null>(null);
  const byId = useRef(new Map<string, L.Polygon>());
  const cb = useRef({ onSelect, onPick, onDrawn, onGateClick, mode });
  cb.current = { onSelect, onPick, onDrawn, onGateClick, mode };

  // Build the map once.
  useEffect(() => {
    if (!box.current || map.current) return;
    const m = L.map(box.current, { zoomControl: true, attributionControl: true, minZoom: 6, maxZoom: 19 }).setView([41.0, -93.75], 11);
    const aerial = L.layerGroup([
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 19, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" }),
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 19, opacity: 0.8 }),
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 19 }),
    ]);
    const topo = L.tileLayer("https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 16, attribution: "USGS The National Map" });
    const soils = L.tileLayer.wms("https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDM.wms", { layers: "mapunitpoly", format: "image/png", transparent: true, minZoom: 12, maxZoom: 19, attribution: "Soils: USDA NRCS" });
    const water = L.tileLayer.wms("https://hydro.nationalmap.gov/arcgis/services/nhd/MapServer/WMSServer", { layers: "4,6,9,10,12", format: "image/png", transparent: true, maxZoom: 19, attribution: "Water: USGS NHD" });
    const parcels = L.tileLayer("https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer/tile/{z}/{y}/{x}", { minZoom: 14, maxNativeZoom: 17, maxZoom: 19, attribution: "Parcels: Regrid" });
    aerial.addTo(m);
    L.control.layers({ "Aerial photo": aerial, "Topo map": topo }, { "Soil types": soils, "Ponds & streams": water, "County parcel lines": parcels }, { position: "topright" }).addTo(m);
    shapes.current = L.featureGroup().addTo(m);
    pickLayer.current = L.featureGroup().addTo(m);
    // Lines may cross while drawing (snapping to an existing corner can look like a crossing and lock up the tool);
    // the finished shape is cleaned up afterwards (cleanShape).
    m.pm.setGlobalOptions({ snappable: true, snapDistance: 15, allowSelfIntersection: true });
    m.on("click", (e: L.LeafletMouseEvent) => { if (cb.current.mode === "pick") cb.current.onPick?.(e.latlng.lat, e.latlng.lng); });
    m.on("pm:create", (e: { layer: L.Layer }) => {
      const g = cleanShape((e.layer as L.Polygon).toGeoJSON().geometry as Shape);
      m.removeLayer(e.layer);
      if (g) cb.current.onDrawn?.(g);
    });
    // Farm names show from county-wide zoom; parcel names once you're close enough to read them.
    const labels = () => { box.current?.classList.toggle("show-labels", m.getZoom() >= 14); box.current?.classList.toggle("show-farm-labels", m.getZoom() >= 12); };
    m.on("zoomend", labels); labels();
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  // Draw the ground and pastures.
  useEffect(() => {
    const g = shapes.current, m = map.current;
    if (!g || !m) return;
    g.clearLayers(); byId.current.clear();
    for (const t of land.tracts) {
      if (!t.shape) continue;
      const hasPastureShapes = land.pastures.some((p) => p.tract_id === t.id && p.shape);
      const on = sel?.kind === "tract" && sel.id === t.id;
      const former = t.tenure === "previously_owned" || t.tenure === "previously_rented";
      const lyr = L.geoJSON(t.shape as never, { style: { color: former ? COLORS.former : t.tenure === "owned" ? COLORS.owned : COLORS.rented, weight: on ? 5 : former ? 2 : 3, dashArray: t.tenure === "owned" ? undefined : former ? "3 6" : "8 6", fill: !hasPastureShapes, fillOpacity: 0.12 }, interactive: !hasPastureShapes });
      lyr.on("click", (e) => { if (cb.current.mode !== "view") return; L.DomEvent.stopPropagation(e); cb.current.onSelect({ kind: "tract", id: t.id }); });
      lyr.eachLayer((l) => byId.current.set(`tract:${t.id}`, l as L.Polygon));
      g.addLayer(lyr);
      // Farm name: big and bold, sitting on the farm's top edge. Click it to open the farm.
      const b = lyr.getBounds();
      g.addLayer(label([b.getNorth(), b.getCenter().lng], t.name, `farm-label${former ? " is-former" : ""}${on ? " is-on" : ""}`, () => cb.current.onSelect({ kind: "tract", id: t.id }, true)));
    }
    // Pastures first, then timber and row-crop areas on top of them.
    const order = [...land.pastures].sort((a, b) => (a.use === "pasture" ? 0 : 1) - (b.use === "pasture" ? 0 : 1));
    for (const p of order) {
      if (!p.shape) continue;
      const on = sel?.kind === "pasture" && sel.id === p.id;
      const t = land.tracts.find((x) => x.id === p.tract_id);
      const gone = !!t && t.tenure !== "owned" && t.tenure !== "rented";
      const c = gone ? COLORS.former : COLORS[p.use] ?? COLORS.pasture;
      const lyr = L.geoJSON(p.shape as never, { style: { color: on ? "#ffffff" : c, weight: on ? 4 : 1.5, fillColor: c, fillOpacity: on ? 0.4 : gone ? 0.08 : p.use === "pasture" ? 0.18 : 0.38 } });
      // Parcel names (only when the farm is split into parcels; otherwise the farm's name says it all).
      if (land.pastures.filter((x) => x.tract_id === p.tract_id).length > 1) {
        const pt = pointOnFeature(feature(p.shape) as never).geometry.coordinates;
        g.addLayer(label([pt[1], pt[0]], p.name, `parcel-label${on ? " is-on" : ""}`, () => cb.current.onSelect({ kind: "pasture", id: p.id }, true)));
      }
      lyr.on("click", (e) => { if (cb.current.mode !== "view") return; L.DomEvent.stopPropagation(e); cb.current.onSelect({ kind: "pasture", id: p.id }); });
      lyr.eachLayer((l) => byId.current.set(`pasture:${p.id}`, l as L.Polygon));
      g.addLayer(lyr);
    }
    // Gates: a heavy bright-yellow line on the parcel's edge, with a dark edge so it stands out on any background.
    for (const gt of land.gates) {
      // Square caps on both lines: the dark one sticks out 1.5px past the yellow on every side, ends included.
      const line = gateLine(gt.shape);
      g.addLayer(L.geoJSON(line as never, { style: { color: "#1c1917", weight: 8, opacity: 0.85, lineCap: "square", lineJoin: "miter" }, interactive: false }));
      const top = L.geoJSON(line as never, { style: { color: "#ffe600", weight: 5, opacity: 1, lineCap: "square", lineJoin: "miter" } });
      // While placing gates, tapping an existing gate takes it off.
      top.on("click", (e) => { if (!cb.current.onGateClick) return; L.DomEvent.stopPropagation(e); cb.current.onGateClick(gt.id); });
      g.addLayer(top);
    }
  }, [land, sel]);

  // Zoom to what's selected (or everything).
  useEffect(() => {
    const m = map.current;
    if (!m || !focus) return;
    let b: L.LatLngBounds | null = null;
    if (focus === "all") { const gb = shapes.current?.getBounds(); b = gb?.isValid() ? gb : null; }
    else {
      const l = byId.current.get(`${focus.kind}:${focus.id}`) ?? (focus.kind === "pasture" ? byId.current.get(`tract:${land.pastures.find((p) => p.id === focus.id)?.tract_id}`) : undefined);
      b = l?.getBounds() ?? null;
    }
    if (b) m.fitBounds(b, { padding: [30, 30], maxZoom: 17 });
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  // County parcels Brian has tapped while adding ground.
  useEffect(() => {
    const g = pickLayer.current;
    if (!g) return;
    g.clearLayers();
    for (const p of picked ?? []) g.addLayer(L.geoJSON(p.shape as never, { style: { color: COLORS.picked, weight: 3, fillOpacity: 0.25 }, interactive: false }));
    // A shape Brian just drew, waiting for a name before it's saved.
    if (draft) g.addLayer(L.geoJSON(draft as never, { style: { color: "#ffffff", weight: 3, dashArray: "6 4", fillColor: COLORS.picked, fillOpacity: 0.3 }, interactive: false }));
  }, [picked, draft]);

  // Drawing, editing and tapping modes.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    box.current?.classList.toggle("cursor-crosshair", mode === "pick");
    box.current?.classList.toggle("drawing", mode !== "view");
    if (mode === "draw") m.pm.enableDraw("Polygon", { snappable: true, snapDistance: 15, allowSelfIntersection: true, finishOn: "dblclick", templineStyle: { color: "#fff" }, hintlineStyle: { color: "#fff", dashArray: [5, 5] }, pathOptions: { color: "#fff", fillOpacity: 0.2 } });
    else m.pm.disableDraw();
    if (mode === "edit" && edit) {
      const l = byId.current.get(`${edit.kind}:${edit.id}`);
      if (l) {
        l.pm.enable({ allowSelfIntersection: true, snappable: true });
        editApi?.({ shape: () => cleanShape(l.toGeoJSON().geometry as Shape) });
        m.fitBounds(l.getBounds(), { padding: [30, 30], maxZoom: 17 });
      }
      return () => { l?.pm.disable(); editApi?.(null); };
    }
  }, [mode, edit, land]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative isolate h-full w-full">
      <div ref={box} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-6 left-2 z-[500] grid grid-cols-2 gap-x-3 rounded-lg bg-white/90 px-2 py-1 text-[10px] leading-4 text-stone-700 shadow md:block md:px-2.5 md:py-1.5 md:text-[11px] md:leading-5">
        <Key c={COLORS.owned} line>Owned</Key><Key c={COLORS.rented} line dashed>Rented</Key>
        <Key c={COLORS.pasture}>Pasture</Key><Key c={COLORS.timber}>Not grazed</Key><Key c={COLORS.former} line dashed>Former farm</Key><Key c="#ffe600" heavy>Gate</Key>
      </div>
    </div>
  );
}

function Key({ c, line, dashed, heavy, children }: { c: string; line?: boolean; dashed?: boolean; heavy?: boolean; children: string }) {
  return (
    <div className="flex items-center gap-1.5">
      {heavy ? <span className="inline-block h-[5px] w-4 rounded-[1px] ring-1 ring-stone-800" style={{ background: c }} />
        : line ? <span className="inline-block w-4 border-t-[3px]" style={{ borderColor: c, borderStyle: dashed ? "dashed" : "solid" }} />
        : <span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: c, opacity: 0.7 }} />}
      {children}
    </div>
  );
}

/** A clickable map label (farm or parcel name). */
function label(at: [number, number], text: string, cls: string, onClick: () => void) {
  const m = L.marker(at, { icon: L.divIcon({ className: "map-label-wrap", html: `<span class="map-label ${cls}">${esc(text)}</span>`, iconSize: [0, 0] }), interactive: true, keyboard: false, riseOnHover: true });
  m.on("click", (e) => { L.DomEvent.stopPropagation(e); onClick(); });
  return m;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
