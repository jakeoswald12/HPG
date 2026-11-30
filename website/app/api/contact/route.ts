import { rpc } from "@/lib/catalog";
import { notifyBrian } from "@/lib/notify";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  try { await rpc("site_contact", { p: b }, false); }
  catch { return Response.json({ error: "Please add your name, a valid email and a message." }, { status: 400 }); }
  await notifyBrian(`Website message from ${b.first} ${b.last}`, `${b.first} ${b.last}\n${b.email}\n${b.phone ?? ""}\n\n${b.message}`).catch(() => {});
  return Response.json({ ok: true });
}
