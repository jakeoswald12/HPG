import { serverSupabase } from "@/lib/supabase/server";
import { startLinks, toolList } from "@/lib/server/elevenAgent";

export const maxDuration = 60;

/* Starts a live Voice conversation: a one-time ElevenLabs link (the API key never leaves the server)
   plus the list of tools the phone should pass back to /api/voice/tool. */
export async function GET() {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  try {
    const t0 = Date.now();
    const { url, token } = await startLinks();
    console.log(`voice session link ${Date.now() - t0}ms`);
    return Response.json({
      signed_url: url,
      conversation_token: token,
      tools: toolList().map((t) => t.name),
      today: new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "long", year: "numeric", month: "long", day: "numeric" }) + ` (${new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" })})`,
    });
  } catch (e) {
    console.error("voice session failed", e);
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
