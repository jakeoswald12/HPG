import { rpc } from "@/lib/catalog";
import { CATALOG_YEAR } from "@/lib/config";

// Heart / un-heart a bull. Returns the device's list token and its lot ids.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!b.v || !b.lot) return Response.json({ error: "bad request" }, { status: 400 });
  try {
    const r = await rpc("site_fav", { p_visitor: b.v, p_lot: b.lot, p_on: !!b.on, p_source: b.source ?? null, p_year: CATALOG_YEAR }, false);
    return Response.json(r);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Could not save" }, { status: 500 });
  }
}
