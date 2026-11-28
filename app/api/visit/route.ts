import { anonDb, cors, device, geo } from "@/lib/server/public";

export async function OPTIONS() { return new Response(null, { status: 204, headers: cors }); }

// One page view on highpointbulls.com. Sent with sendBeacon as plain text, so no preflight.
export async function POST(req: Request) {
  let b: { v?: string; path?: string; title?: string; ref?: string } = {};
  try { b = JSON.parse(await req.text()); } catch { /* ignore */ }
  if (!b.v || /bot|crawl|spider|preview/i.test(req.headers.get("user-agent") ?? "")) return new Response(null, { status: 204, headers: cors });
  const g = geo(req.headers);
  await anonDb().rpc("track_visit", {
    p_visitor: b.v, p_path: b.path ?? null, p_title: b.title ?? null, p_referrer: b.ref || null,
    p_city: g.city, p_region: g.region, p_country: g.country, p_device: device(req.headers.get("user-agent") ?? ""),
  });
  return new Response(null, { status: 204, headers: cors });
}
