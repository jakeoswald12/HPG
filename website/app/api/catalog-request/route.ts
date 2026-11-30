import { rpc } from "@/lib/catalog";
import { CATALOG_YEAR, SALE } from "@/lib/config";
import { notifyBrian } from "@/lib/notify";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  try {
    await rpc("site_catalog_request", { p: { ...b, year: CATALOG_YEAR } }, false);
  } catch (e) {
    const msg = String((e as Error).message);
    return Response.json({ error: /mailing address/.test(msg) ? "Please add your mailing address." : /required/.test(msg) ? "Please add your first and last name and a valid email." : "Something went wrong — please call us instead." }, { status: 400 });
  }
  await notifyBrian(`${b.kind === "mail" ? "Mailed catalog request" : "Digital catalog download"}: ${b.first} ${b.last}`,
    [`${b.first} ${b.last}`, b.email, b.phone, b.kind === "mail" ? `${b.line1}, ${b.city}, ${b.state} ${b.zip}` : `ZIP ${b.zip ?? ""}`, b.heard ? `Heard about us: ${b.heard}` : ""].filter(Boolean).join("\n")).catch(() => {});
  return Response.json({ ok: true, pdf: b.kind === "mail" ? null : SALE.pdfUrl });
}
