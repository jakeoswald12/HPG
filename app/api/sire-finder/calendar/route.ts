import { NextResponse } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";
import { syncCalendar } from "@/lib/server/sireCalendar";

export const maxDuration = 60;

export async function POST() {
  const sb = await serverSupabase();
  const { data: staff } = await sb.rpc("is_staff");
  if (!staff) return NextResponse.json({ error: "Staff only" }, { status: 403 });
  const r = await syncCalendar(sb);
  return NextResponse.json(r, { status: r.error ? 502 : 200 });
}
