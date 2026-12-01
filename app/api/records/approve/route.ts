import { serverSupabase } from "@/lib/supabase/server";

/* The approval card under a Voice answer: Approve (optionally minus some rows), Discard, or Undo after approving. */
const TABLES = ["breeding_events", "calvings", "weanings"] as const;

export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { batch_id, action, remove } = (await req.json()) as { batch_id: string; action: "approve" | "discard" | "undo"; remove?: string[] };
  if (!batch_id) return Response.json({ error: "Missing batch" }, { status: 400 });
  const email = auth.user.email ?? "";
  const drop = new Map<string, string[]>();
  (remove ?? []).forEach((k) => { const [t, id] = k.split(":"); drop.set(t, [...(drop.get(t) ?? []), id]); });
  let count = 0;
  for (const t of TABLES) {
    if (action === "approve") {
      const gone = drop.get(t) ?? [];
      if (gone.length) await sb.from(t).delete().eq("batch_id", batch_id).eq("status", "pending").in("id", gone);
      const { data, error } = await sb.from(t).update({ status: "confirmed", confirmed_at: new Date().toISOString(), confirmed_by: email }).eq("batch_id", batch_id).eq("status", "pending").select("id");
      if (error) return Response.json({ error: error.message }, { status: 500 });
      count += data?.length ?? 0;
    } else if (action === "discard") {
      const { data } = await sb.from(t).delete().eq("batch_id", batch_id).eq("status", "pending").select("id");
      count += data?.length ?? 0;
    } else {
      const { data: sent } = await sb.from(t).select("id").eq("batch_id", batch_id).not("aaa_sent_at", "is", null).limit(1);
      if (sent?.length) return Response.json({ error: "Some of these were already sent to AAA, so they can't be undone here. Fix them on the Breeding or Calving page." }, { status: 409 });
      const { data } = await sb.from(t).delete().eq("batch_id", batch_id).select("id");
      count += data?.length ?? 0;
    }
  }
  return Response.json({ ok: true, count });
}
