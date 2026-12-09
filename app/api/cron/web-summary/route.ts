import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/config";
import { isCronRequest } from "@/lib/server/cronAuth";

// Daily website summary for Brian (Vercel Cron, 7:05am Central). Emails once RESEND_API_KEY and WEB_SUMMARY_TO are set;
// the same numbers are always on the Web Activity page.
export async function GET(req: Request) {
  if (!isCronRequest(req)) return new Response("unauthorized", { status: 401 });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) { console.error("web-summary: SUPABASE_SERVICE_ROLE_KEY not set"); return Response.json({ skipped: "SUPABASE_SERVICE_ROLE_KEY not set" }); }
  const sb = createClient(SUPABASE_URL, key, { auth: { persistSession: false } });
  const since = new Date(Date.now() - 864e5).toISOString();
  const [{ data: reqs }, { count: unmailed }, { data: hot }, { count: visitors }, { count: favs }] = await Promise.all([
    sb.from("catalog_requests").select("first_name,last_name,kind,city,state").gte("created_at", since),
    sb.from("catalog_requests").select("id", { count: "exact", head: true }).eq("kind", "mail").is("mailed_at", null),
    sb.from("web_people").select("person_id,points,people(first_name,last_name)").eq("interest", "hot").order("points", { ascending: false }).limit(10),
    sb.from("site_visitors").select("id", { count: "exact", head: true }).gte("last_seen", since),
    sb.from("favorite_log").select("id", { count: "exact", head: true }).eq("on_off", true).gte("at", since),
  ]);
  const app = process.env.APP_URL || "https://hpg.vercel.app";
  const lines = [
    `<h2 style="margin:0 0 8px">High Point website — last 24 hours</h2>`,
    `<p>${visitors ?? 0} visitors · ${favs ?? 0} bulls saved · ${reqs?.length ?? 0} catalog requests</p>`,
    reqs?.length ? `<ul>${reqs.map((r) => `<li>${r.first_name} ${r.last_name}${r.city ? ` (${r.city}, ${r.state})` : ""} — ${r.kind === "mail" ? "wants a printed catalog" : "got the digital catalog"}</li>`).join("")}</ul>` : "",
    `<p><b>${unmailed ?? 0}</b> printed catalog${unmailed === 1 ? "" : "s"} waiting to mail.</p>`,
    hot?.length ? `<p><b>Hot prospects:</b> ${hot.map((h) => { const p = h.people as unknown as { first_name: string; last_name: string } | null; return `${p?.first_name} ${p?.last_name}`; }).join(", ")}</p>` : "",
    `<p><a href="${app}/web-activity">Open Web Activity →</a></p>`,
  ].join("");
  const to = process.env.WEB_SUMMARY_TO, resend = process.env.RESEND_API_KEY;
  let sent = false;
  if (to && resend && ((reqs?.length ?? 0) > 0 || (unmailed ?? 0) > 0 || (hot?.length ?? 0) > 0)) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || "High Point Website <bulls@highpointbulls.com>", to: to.split(","), subject: `Website: ${reqs?.length ?? 0} new catalog request${reqs?.length === 1 ? "" : "s"}, ${unmailed ?? 0} to mail`, html: lines }) });
    sent = r.ok;
  }
  console.log("web-summary ran", JSON.stringify({ sent, requests: reqs?.length ?? 0 }));
  return Response.json({ sent, requests: reqs?.length ?? 0, unmailed, hot: hot?.length ?? 0 });
}
