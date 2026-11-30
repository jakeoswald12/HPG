import "server-only";
import fs from "node:fs";
import path from "node:path";
import { CATALOG_YEAR, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import type { Bull } from "@/lib/bulls";
import videos from "@/content/videos.json";

export async function rpc<T>(fn: string, args: Record<string, unknown>, revalidate: number | false = 300): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    ...(revalidate === false ? { cache: "no-store" as const } : { next: { revalidate, tags: [fn] } }),
  });
  if (!res.ok) throw new Error(`${fn} failed: ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

function photoFor(year: number, lot: string) {
  for (const ext of ["webp", "jpg"]) {
    const rel = `/img/lots/${year}/${lot}.${ext}`;
    if (fs.existsSync(path.join(process.cwd(), "public", rel))) return rel;
  }
  return PLACEHOLDER_PHOTO;
}
/** Until individual bull photos arrive, every lot shows the same ranch photo. Drop real ones in public/img/lots/<year>/<lot>.jpg. */
const PLACEHOLDER_PHOTO = "/img/site/img_3190.jpg";

export async function getCatalog(year = CATALOG_YEAR): Promise<Bull[]> {
  const [rows, tags] = await Promise.all([
    rpc<Bull[]>("site_catalog", { p_year: year }),
    rpc<Record<string, "crowd" | "sleeper">>("site_tags", { p_year: year }, 600).catch(() => ({} as Record<string, "crowd" | "sleeper">)),
  ]);
  const vids = (videos as unknown as Record<string, Record<string, string>>)[String(year)] ?? {};
  return rows.map((b) => ({ ...b, photo: photoFor(year, b.lot), video: vids[b.lot] ?? null, tag: tags[b.id] ?? null }));
}

export async function getBull(lot: string, year = CATALOG_YEAR) {
  const all = await getCatalog(year);
  return { bull: all.find((b) => b.lot === lot) ?? null, all };
}
