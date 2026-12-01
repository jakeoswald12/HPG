import { gateway, transcribe } from "ai";
import { serverSupabase } from "@/lib/supabase/server";

export const maxDuration = 60;

const NOTE_HINT = "A cattle rancher dictating notes about a bull, cow or customer: looks, structure, feet, disposition, calving, EPDs (CED, BW, WW, YW, Marb, $M, $W, $B), sires, dams, buyers and sales. Written with normal punctuation.";
const QUESTION_HINT = "A cattle rancher asking about his Angus and SimAngus herd, bull sale, buyers, EPDs (CED, BW, WW, YW, Marb, $M, $W, $B), sires, heifers, lots and invoices.";
const FILLER = /^(thanks? (you )?for watching|thank you\.?|you|bye\.?|\.+|context:?)$/i;
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9$ ]+/g, " ").split(/\s+/).filter((w) => w.length > 1);

/** True when the "transcript" is really the hint echoed back, or a filler line heard in silence. */
function isEcho(text: string, hint: string) {
  const t = text.replace(/#+/g, " ").trim();
  if (!t || FILLER.test(t)) return true;
  if (/^\s*context\s*:/i.test(text)) return true;
  const w = words(t); if (!w.length) return true;
  const h = new Set(words(hint));
  return w.length >= 4 && w.filter((x) => h.has(x)).length / w.length > 0.6;
}

// Voice from the Ask screen and the notes boxes: the device records audio, we turn it into text here.
// (Browser speech recognition is unreliable on iPhones, especially in home-screen apps.)
export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const audio = new Uint8Array(await req.arrayBuffer());
  if (audio.byteLength < 1200) return Response.json({ text: "" });
  if (audio.byteLength > 20_000_000) return Response.json({ error: "That recording is too long." }, { status: 413 });
  const forNotes = new URL(req.url).searchParams.get("for") === "note";
  try {
    const r = await transcribe({
      model: gateway.transcriptionModel("openai/gpt-4o-mini-transcribe"),
      audio,
      providerOptions: { openai: { language: "en", prompt: forNotes ? NOTE_HINT : QUESTION_HINT } },
      abortSignal: AbortSignal.timeout(45_000),
    });
    const text = r.text.trim();
    // A silent recording makes the transcriber hand back its own hint (or a stock filler line) instead of nothing.
    if (isEcho(text, forNotes ? NOTE_HINT : QUESTION_HINT)) return Response.json({ text: "" });
    return Response.json({ text });
  } catch (e) {
    console.error("transcribe failed", e);
    return Response.json({ error: "I couldn't make out the recording. Try again, or type the question." }, { status: 502 });
  }
}
