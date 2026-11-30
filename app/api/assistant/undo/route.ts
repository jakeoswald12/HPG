import { serverSupabase } from "@/lib/supabase/server";
import { undoChange } from "@/lib/server/voiceActions";

// The Undo button on a Voice change card.
export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { id } = (await req.json()) as { id?: string };
  if (!id) return Response.json({ error: "Which change?" }, { status: 400 });
  const r = await undoChange(sb, auth.user.email ?? "", id);
  return Response.json(r, { status: "error" in r ? 400 : 200 });
}
