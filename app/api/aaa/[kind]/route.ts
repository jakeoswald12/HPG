import { serverSupabase } from "@/lib/supabase/server";
import { FILE_NAMES, buildBreedingFile, buildCalvingFile, planBreeding, planCalvingWeaning } from "@/lib/server/aaaExport";

/* AAA upload files.
   GET  ?season=spring-2027            → what would go in the file, and anything AAA will reject (the "Ready for AAA" check)
   GET  ?season=spring-2027&download=1 → the .xlsx, filled into AAA's own spreadsheet; records are tagged with this file
   POST { submission_id }              → "I uploaded it": marks those records sent so they're never sent twice */
export const maxDuration = 60;
type Kind = "breeding" | "calving_weaning";

export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = (await ctx.params) as { kind: Kind };
  if (kind !== "breeding" && kind !== "calving_weaning") return Response.json({ error: "Unknown file" }, { status: 404 });
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const u = new URL(req.url);
  const season = u.searchParams.get("season") ?? "";
  if (!/^(spring|fall)-\d{4}$/.test(season)) return Response.json({ error: "Pick a season" }, { status: 400 });
  const all = u.searchParams.get("all") === "1";
  try {
    if (kind === "breeding") {
      const plan = await planBreeding(sb, season, all);
      if (u.searchParams.get("download") !== "1") return Response.json({ rows: plan.rows.length, cows: plan.cows, problems: plan.problems, preview: plan.rows.slice(0, 400) });
      if (!plan.rows.length) return Response.json({ error: "Nothing new to send for that season." }, { status: 400 });
      const buf = await buildBreedingFile(sb, plan);
      const { data: sub } = await sb.from("aaa_submissions").insert({ kind, filename: FILE_NAMES.breeding, row_count: plan.rows.length, label: season, created_by: auth.user.email }).select("id").single();
      if (sub) for (let i = 0; i < plan.eventIds.length; i += 300) await sb.from("breeding_events").update({ aaa_submission_id: sub.id }).in("id", plan.eventIds.slice(i, i + 300));
      return file(buf, FILE_NAMES.breeding, sub?.id);
    }
    const plan = await planCalvingWeaning(sb, season, all);
    if (u.searchParams.get("download") !== "1") return Response.json({ rows: plan.rows.length, problems: plan.problems, preview: plan.rows.slice(0, 400) });
    if (!plan.rows.length) return Response.json({ error: "Nothing new to send for that season." }, { status: 400 });
    const buf = await buildCalvingFile(sb, plan);
    const { data: sub } = await sb.from("aaa_submissions").insert({ kind, filename: FILE_NAMES.calving_weaning, row_count: plan.rows.length, label: season, created_by: auth.user.email }).select("id").single();
    if (sub) {
      for (let i = 0; i < plan.calvingIds.length; i += 300) await sb.from("calvings").update({ aaa_submission_id: sub.id }).in("id", plan.calvingIds.slice(i, i + 300));
      for (let i = 0; i < plan.weaningIds.length; i += 300) await sb.from("weanings").update({ aaa_submission_id: sub.id }).in("id", plan.weaningIds.slice(i, i + 300));
    }
    return file(buf, FILE_NAMES.calving_weaning, sub?.id);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { submission_id } = (await req.json()) as { submission_id: string };
  const now = new Date().toISOString();
  const { error } = await sb.from("aaa_submissions").update({ sent_at: now, sent_by: auth.user.email }).eq("id", submission_id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const tables = kind === "breeding" ? ["breeding_events"] : ["calvings", "weanings"];
  let n = 0;
  for (const t of tables) { const { data } = await sb.from(t).update({ aaa_sent_at: now }).eq("aaa_submission_id", submission_id).is("aaa_sent_at", null).select("id"); n += data?.length ?? 0; }
  return Response.json({ ok: true, marked: n });
}

function file(buf: Buffer, name: string, id?: string) {
  return new Response(new Uint8Array(buf), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${name}"`, "X-Submission-Id": id ?? "", "Cache-Control": "no-store",
  } });
}
