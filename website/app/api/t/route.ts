import { rpc } from "@/lib/catalog";
import { client, geo } from "@/lib/server";

// Tracking ingest. The browser sends a small JSON batch as text/plain (no CORS preflight, works with sendBeacon).
export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (/bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return new Response(null, { status: 204 });
  let b: { v?: string; s?: string; ctx?: Record<string, unknown>; events?: unknown[] } = {};
  try { b = JSON.parse(await req.text()); } catch { return new Response(null, { status: 204 }); }
  if (!b.v || !Array.isArray(b.events)) return new Response(null, { status: 204 });
  const ctx = { ...(b.ctx ?? {}), ...geo(req.headers), ...client(req.headers) };
  try {
    await rpc("site_track", { p: { v: b.v, s: b.s, ctx, events: b.events.slice(0, 60) } }, false);
  } catch (e) {
    console.error(e);
  }
  return new Response(null, { status: 204 });
}
