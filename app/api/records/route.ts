import { serverSupabase } from "@/lib/supabase/server";
import { prepareRecords, saveRecords, type RecordIn } from "@/lib/server/records";

/* Breeding / preg check / calving / weaning records typed into the Breeding and Calving pages.
   Same matching and math as Voice, but saved as confirmed (he's looking right at them). */
export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { records, check } = (await req.json()) as { records: RecordIn[]; check?: boolean };
  if (!Array.isArray(records) || !records.length) return Response.json({ error: "Nothing to save." }, { status: 400 });
  try {
    const { prepared, problems } = await prepareRecords(sb, records, { voice: false });
    if (check || problems.length) return Response.json({ preview: prepared.map((p) => p.shown), problems });
    const saved = await saveRecords(sb, prepared, { voice: false, email: auth.user.email ?? "" });
    return Response.json({ saved: saved.rows.length, rows: saved.rows, batch_id: saved.batch_id });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
