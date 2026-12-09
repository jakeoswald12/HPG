import { z } from "zod";
import { serverSupabase } from "@/lib/supabase/server";
import { buildAssistant } from "@/lib/server/assistantTools";
import { repair } from "@/lib/server/elevenAgent";

export const maxDuration = 60;

type Json = Record<string, unknown>;

/* The live conversation's hands: the ElevenLabs agent asks the phone to run a tool, the phone posts it here,
   and we run the same tool the typed assistant uses. Anything to show on screen (tables, records to approve,
   choices to tap, change cards with Undo) comes back alongside a short result for the agent to talk from. */
export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { name, params, said } = (await req.json()) as { name: string; params: Json; said?: string };
  // Voice opening pings this so the server is already running (a cold start was costing 7-8 seconds on the first lookup).
  if (name === "__warm") return Response.json({ ok: true });
  const a = buildAssistant(sb, auth.user.email ?? "", () => said ?? "");
  const t = (a.tools as unknown as Record<string, { inputSchema: z.ZodType; execute?: (input: unknown, opts: unknown) => Promise<unknown> }>)[name];
  if (!t?.execute) return Response.json({ result: JSON.stringify({ error: `No tool called ${name}.` }) });
  const schema = z.toJSONSchema(t.inputSchema, { io: "input", unrepresentable: "any" }) as Json;
  const parsed = t.inputSchema.safeParse(repair(params ?? {}, schema));
  if (!parsed.success) return Response.json({ result: JSON.stringify({ error: "Those inputs didn't fit: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }) });
  const t0 = Date.now();
  let out: unknown;
  try { out = await t.execute(parsed.data, { toolCallId: "live", messages: [] }); }
  catch (e) { out = { error: e instanceof Error ? e.message : String(e) }; }
  const err = (out as { error?: string } | null)?.error;
  if (err || a.gaps.length) {
    try { await sb.from("assistant_log").insert({ asked_by: auth.user.email, question: said ?? "", conversation: [], outcome: err ? "error" : "gap", detail: `[live voice] ${name}: ${err ?? a.gaps.join(" | ")}`, tool_calls: [{ tool: name, input: parsed.data, ms: Date.now() - t0 }], seconds: Math.round((Date.now() - t0) / 1000) }); } catch { /* never block */ }
  }
  console.log(`voice tool ${name} ${Date.now() - t0}ms`);
  let result = JSON.stringify(out ?? { ok: true });
  if (result.length > 12000) result = result.slice(0, 12000) + "… (cut short; put the full list on screen with show_table)";
  return Response.json({ result, cards: a.cards.slice(0, 12), blocks: a.blocks, changes: a.changes, records_updates: a.recordsUpdates });
}
