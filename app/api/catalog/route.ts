import { anonDb, cors, saleBookUrl, SALE_BOOKS } from "@/lib/server/public";

export async function OPTIONS() { return new Response(null, { status: 204, headers: cors }); }

// "Get the sale book" form on highpointbulls.com.
export async function POST(req: Request) {
  let b: { v?: string; first?: string; last?: string; email?: string; phone?: string; year?: number } = {};
  try { b = JSON.parse(await req.text()); } catch { /* ignore */ }
  const year = Number(b.year) || Math.max(...Object.keys(SALE_BOOKS).map(Number));
  const { error } = await anonDb().rpc("request_catalog", {
    p_visitor: b.v ?? null, p_first: b.first ?? "", p_last: b.last ?? "", p_email: b.email ?? "", p_phone: b.phone ?? null, p_year: year,
  });
  if (error) return Response.json({ error: /required/.test(error.message) ? "Please enter your name and a valid email." : "Something went wrong. Please try again." }, { status: 400, headers: cors });
  return Response.json({ url: saleBookUrl(year) }, { headers: cors });
}
