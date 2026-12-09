import { gzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/config";
import { serverSupabase } from "@/lib/supabase/server";

export const maxDuration = 300;

/* Nightly backup of the whole database (every table, including Brian's catalog descriptions and their
   edit history), 2:30am Central. One gzipped JSON file per night, kept 60 days.

   Where it goes:
   - Vercel Blob (private), outside Supabase, once a Blob store is connected to this project
     (that sets BLOB_READ_WRITE_TOKEN). This is the real off-site copy.
   - Until then, a private "backups" bucket in Supabase Storage, so there is still a nightly copy
     separate from the live tables.

   Runs from Vercel Cron, or by a signed-in staff member opening /api/cron/backup to run it now. */
const KEEP_DAYS = 60;

export async function GET(req: Request) {
  // Vercel Cron sends the CRON_SECRET when one is set; if none is set, it identifies itself as vercel-cron.
  // Either way the worst a stranger could do is trigger an extra backup: nothing is returned but a summary.
  const secret = process.env.CRON_SECRET;
  const fromCron = secret ? req.headers.get("authorization") === `Bearer ${secret}` : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron");
  if (!fromCron) {
    const sb = await serverSupabase();
    const { data: auth } = await sb.auth.getUser();
    const { data: staff } = auth.user ? await sb.from("staff").select("email").eq("email", auth.user.email ?? "").maybeSingle() : { data: null };
    if (!staff) return new Response("unauthorized", { status: 401 });
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) { console.error("backup: SUPABASE_SERVICE_ROLE_KEY not set"); return Response.json({ error: "SUPABASE_SERVICE_ROLE_KEY not set" }, { status: 500 }); }
  const db = createClient(SUPABASE_URL, key, { auth: { persistSession: false } });
  const t0 = Date.now();

  const { data: tables, error: listErr } = await db.rpc("backup_table_list");
  if (listErr || !tables) { console.error("backup: list failed", listErr); return Response.json({ error: listErr?.message }, { status: 500 }); }

  const dump: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  const failed: string[] = [];
  for (const t of tables as string[]) {
    const { data, error } = await db.rpc("backup_table_rows", { t });
    if (error) { failed.push(`${t}: ${error.message}`); continue; }
    dump[t] = (data as unknown[]) ?? [];
    counts[t] = dump[t].length;
  }
  const stamp = new Date().toISOString();
  const file = gzipSync(Buffer.from(JSON.stringify({ taken_at: stamp, tables: dump })));
  const name = `hpg-backup-${stamp.slice(0, 10)}.json.gz`;

  const saved: string[] = [];
  // Off-site: Vercel Blob
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const { put, list, del } = await import("@vercel/blob");
      await put(`backups/${name}`, file, { access: "private", contentType: "application/gzip", allowOverwrite: true, addRandomSuffix: false });
      saved.push("vercel-blob");
      const { blobs } = await list({ prefix: "backups/" });
      const old = blobs.filter((b) => Date.now() - new Date(b.uploadedAt).getTime() > KEEP_DAYS * 864e5).map((b) => b.url);
      if (old.length) await del(old);
    } catch (e) { failed.push(`vercel-blob: ${e instanceof Error ? e.message : String(e)}`); }
  }
  // Separate copy in Supabase Storage (private bucket)
  {
    const { error } = await db.storage.from("backups").upload(name, file, { contentType: "application/gzip", upsert: true });
    if (error) failed.push(`supabase-storage: ${error.message}`);
    else {
      saved.push("supabase-storage");
      const { data: files } = await db.storage.from("backups").list("", { limit: 1000 });
      const old = (files ?? []).filter((f) => f.created_at && Date.now() - new Date(f.created_at).getTime() > KEEP_DAYS * 864e5).map((f) => f.name);
      if (old.length) await db.storage.from("backups").remove(old);
    }
  }

  const summary = {
    file: name, bytes: file.length, tables: Object.keys(dump).length, saved_to: saved, failed,
    final_descriptions: (dump.bull_descriptions as { kind: string }[] | undefined)?.filter((r) => r.kind === "final").length ?? 0,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  if (failed.length || !saved.length) console.error("backup problem", JSON.stringify(summary));
  else console.log("backup ok", JSON.stringify({ ...summary, rows: counts }));
  return Response.json(summary, { status: saved.length ? 200 : 500 });
}
