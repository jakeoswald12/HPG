import { rpc } from "@/lib/catalog";

// Who is this device? Used by the catalog gate, and for Brian's suggestions.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const v = u.searchParams.get("v"); const list = u.searchParams.get("list");
  if (!v) return Response.json({ known: false, picks: [] });
  const [me, picks] = await Promise.all([
    rpc<{ known: boolean; first: string | null } | null>("site_me", { p_visitor: v }, false).catch(() => null),
    rpc<{ lot: string; note: string | null }[]>("site_picks", { p_visitor: v, p_list: list }, false).catch(() => []),
  ]);
  return Response.json({ known: !!me?.known, first: me?.first ?? null, picks });
}
