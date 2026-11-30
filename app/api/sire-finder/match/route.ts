import { NextResponse } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";
import { saleBookMatch } from "@/lib/server/sireSources";

// Sale-book bulls that meet Sire Finder's EPD filters. Angus Media's search applies the filters on its side with
// this week's EPDs; it returns the matching bulls, not their values, so this answers with registration numbers.
export const maxDuration = 60;

export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: staff } = await sb.rpc("is_staff");
  if (!staff) return NextResponse.json({ error: "Staff only" }, { status: 403 });
  const { filters } = (await req.json()) as { filters: { trait: string; mode: "pct" | "range"; top?: number; min?: number | null; max?: number | null }[] };
  try { return NextResponse.json({ regs: await saleBookMatch(filters ?? []) }); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
