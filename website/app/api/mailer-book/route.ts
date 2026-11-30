import { rpc } from "@/lib/catalog";
import { CATALOG_YEAR } from "@/lib/config";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const r = await rpc<{ ok: boolean; first?: string }>("site_mailer_book", { p_code: b.code, p_visitor: b.v, p_year: CATALOG_YEAR + 1 }, false).catch(() => ({ ok: false }));
  return Response.json(r);
}
