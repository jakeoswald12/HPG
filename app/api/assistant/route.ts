import { generateText, isStepCount } from "ai";
import { serverSupabase } from "@/lib/supabase/server";
import { assistantPrompt, buildAssistant } from "@/lib/server/assistantTools";
import { relevantCards } from "@/lib/cardFilter";

export const maxDuration = 200;

export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { messages } = (await req.json()) as { messages: { role: "user" | "assistant"; content: string }[] };
  const started = Date.now();
  const question = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const { tools, cards, blocks, changes, gaps, calls, recordsUpdates } = buildAssistant(sb, auth.user.email ?? "", () => question);
  const log = async (outcome: "timeout" | "error" | "gap", detail: string) => {
    try { await sb.from("assistant_log").insert({ asked_by: auth.user!.email, question, conversation: messages, outcome, detail, tool_calls: calls, seconds: Math.round((Date.now() - started) / 1000) }); } catch { /* logging must never break the answer */ }
  };

  try {
    const result = await generateText({
      model: "anthropic/claude-sonnet-5.5",
      system: assistantPrompt(new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" })),
      messages,
      tools,
      stopWhen: isStepCount(16),
      abortSignal: AbortSignal.timeout(175_000),
    });
    if (gaps.length) await log("gap", gaps.join(" | "));
    const text = result.text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^\s*[-*]\s+/gm, "");
    // Only cards for the records the answer talks about (a top-10 lookup shouldn't put 10 cards on screen).
    return Response.json({ text, cards: relevantCards(cards, text, blocks.some((b) => b.type === "table")).slice(0, 12), blocks, changes, records_updates: recordsUpdates });
  } catch (e: unknown) {
    const m = e instanceof Error ? e.message : String(e);
    if (/abort|timeout/i.test(m) || (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")))
    { await log("timeout", `Stopped after ${Math.round((Date.now() - started) / 1000)}s with ${calls.length} lookups`); return Response.json({ text: changes.length ? "That took me too long to finish. Here's what I did get done." : "Sorry, that took me too long to figure out. Can you ask me a simpler question?", cards, blocks, changes }, { status: 200 }); }
    if (/credits|free tier|no_providers|RestrictedModels/i.test(m)) return Response.json({ text: "The assistant isn't switched on yet: its AI account needs credits added.", cards }, { status: 503 });
    await log("error", m.slice(0, 2000));
    return Response.json({ text: changes.length ? "Something went wrong partway through. Here's what I did get done." : "Sorry, I couldn't reach the assistant just now.", error: e instanceof Error ? e.message : String(e), cards, changes }, { status: 500 });
  }
}
