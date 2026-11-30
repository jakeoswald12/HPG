import { rpc } from "@/lib/catalog";
import { SITE_URL } from "@/lib/config";
import { sendEmail, sendText } from "@/lib/notify";

// Email or text a favorites list link. Records the share (and, when sent to yourself, links this device to you).
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!b.list || !b.v || !(b.email || b.phone)) return Response.json({ error: "Add an email or phone number." }, { status: 400 });
  try {
    await rpc("site_list_share", { p: b }, false);
  } catch {
    return Response.json({ error: "Could not send — please try again." }, { status: 400 });
  }
  const url = `${SITE_URL}/list/${b.list}`;
  const who = b.self ? "Your" : b.fromName ? `${b.fromName}'s` : "A";
  let sent = false;
  if (b.channel === "text" && b.phone) sent = await sendText(b.phone, `${who} High Point Genetics bull list: ${url}`);
  if (b.channel === "email" && b.email) sent = await sendEmail(b.email, `${who} High Point Genetics bull list`,
    `<p>${who} favorite bulls from the High Point Genetics sale offering:</p><p><a href="${url}">${url}</a></p><p>Open it on any phone or computer — no login needed.</p>`);
  return Response.json({ ok: true, sent, url });
}
