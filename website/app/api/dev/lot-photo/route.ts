import fs from "node:fs";
import path from "node:path";
import urls from "@/content/lot-photo-urls-2026.json";

// Development-only helper: the sale-book site blocks server downloads, so a browser tab on that site
// fetches each lot photo, shrinks it, and posts it here to be saved into public/img/lots/2026.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Private-Network": "true",
};
const dev = process.env.NODE_ENV === "development";

export async function OPTIONS() { return new Response(null, { status: 204, headers }); }
export async function GET() {
  if (!dev) return new Response("Not found", { status: 404 });
  return Response.json(urls, { headers });
}
export async function POST(req: Request) {
  if (!dev) return new Response("Not found", { status: 404 });
  const lot = new URL(req.url).searchParams.get("lot") ?? "";
  if (!/^[0-9A-Za-z-]{1,6}$/.test(lot)) return new Response("bad lot", { status: 400, headers });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length < 5000) return new Response("too small", { status: 400, headers });
  const dir = path.join(process.cwd(), "public/img/lots/2026");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${lot}.jpg`), buf);
  return Response.json({ ok: true, bytes: buf.length }, { headers });
}
