import { gateway, transcribe } from "ai";
import { serverSupabase } from "@/lib/supabase/server";

export const maxDuration = 60;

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
      providerOptions: { openai: { language: "en", prompt: forNotes
        ? "A cattle rancher dictating notes about a bull, cow or customer: looks, structure, feet, disposition, calving, EPDs (CED, BW, WW, YW, Marb, $M, $W, $B), sires, dams, buyers and sales. Written with normal punctuation."
        : "A cattle rancher asking about his Angus and SimAngus herd, bull sale, buyers, EPDs (CED, BW, WW, YW, Marb, $M, $W, $B), sires, heifers, lots and invoices." } },
      abortSignal: AbortSignal.timeout(45_000),
    });
    return Response.json({ text: r.text.trim() });
  } catch (e) {
    console.error("transcribe failed", e);
    return Response.json({ error: "I couldn't make out the recording. Try again, or type the question." }, { status: 502 });
  }
}
