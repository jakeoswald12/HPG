import { rpc } from "@/lib/catalog";

// GET /api/list?id=<token>&v=<visitor>  → the list. POST {id, v, adopt:true} copies it onto this device.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id"); const v = u.searchParams.get("v");
  if (!id) return Response.json(null);
  const r = await rpc("site_list", { p_token: id, p_visitor: v }, false).catch(() => null);
  return Response.json(r);
}
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!b.id || !b.v) return Response.json({ error: "bad request" }, { status: 400 });
  const r = await rpc("site_list_adopt", { p_token: b.id, p_visitor: b.v }, false).catch(() => null);
  return Response.json(r);
}
