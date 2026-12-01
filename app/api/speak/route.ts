import { gateway, experimental_streamSpeech as streamSpeech } from "ai";
import { serverSupabase } from "@/lib/supabase/server";
import { VOICES, type VoiceName } from "@/lib/voices";

export const maxDuration = 60;
// Flash starts talking in well under a second; v4 Turbo through the gateway took ~11s to first sound in testing.
const MODELS = ["elevenlabs/eleven-flash-v2.5", "elevenlabs/eleven-v4-turbo"];

/* Read an answer out loud in a real voice (ElevenLabs): Doug or Betty.
   GET so the phone can start playing while the audio is still coming in.
   Uses our own ElevenLabs key when one is set (ELEVENLABS_API_KEY), otherwise ElevenLabs through the AI Gateway. */
export async function GET(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return new Response("Sign in first", { status: 401 });
  const u = new URL(req.url);
  const v = (u.searchParams.get("v") ?? "doug") as VoiceName;
  const voice = VOICES[v] ?? VOICES.doug;
  const text = speakable((u.searchParams.get("t") ?? "").slice(0, 2500));
  if (!text.trim()) return new Response("Nothing to say", { status: 400 });
  const headers = { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" };

  const key = process.env.ELEVENLABS_API_KEY;
  const pick = u.searchParams.get("m"); // for speed tests: ?m=elevenlabs/eleven-flash-v2.5 (gateway) or ?m=direct:eleven_multilingual_v2
  const directModel = pick?.startsWith("direct:") ? pick.slice(7) : process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
  // Multilingual v2: ElevenLabs' most natural steady voice, ~0.8s to first sound in testing (Flash ~0.5–1.2s, gateway v4 Turbo ~11s).
  if (key && (!pick || pick.startsWith("direct:"))) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice.id}/stream?output_format=mp3_44100_128`, {
      method: "POST", headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: directModel, voice_settings: { stability: 0.5, similarity_boost: 0.8, speed: 1.0 } }),
      signal: AbortSignal.timeout(30_000),
    });
    if (r.ok && r.body) return new Response(r.body, { headers: { ...headers, "X-Voice-Source": `elevenlabs:${directModel}` } });
    console.error("elevenlabs direct failed", r.status, await r.text().catch(() => ""));
  }

  const models = pick && !pick.startsWith("direct:") && /^elevenlabs\/[a-z0-9.\-]+$/.test(pick) ? [pick] : MODELS;
  for (const model of models) {
    try {
      const s = streamSpeech({ model: gateway.speechModel(model), text, voice: voice.id, outputFormat: { type: "audio/mpeg" }, abortSignal: AbortSignal.timeout(40_000) });
      // Wait for the first chunk so a failure here can fall through to the next model (or the phone's own voice).
      const it = s.audioStream[Symbol.asyncIterator]();
      const t0 = Date.now();
      const first = await it.next();
      console.log("speech first chunk", model, Date.now() - t0, "ms");
      if (first.done || !first.value?.length) throw new Error("no audio");
      const body = new ReadableStream<Uint8Array>({
        start(c) { c.enqueue(first.value); },
        async pull(c) { const n = await it.next(); if (n.done) c.close(); else c.enqueue(n.value); },
        cancel() { it.return?.(); },
      });
      return new Response(body, { headers: { ...headers, "X-Voice-Source": `gateway:${model}` } });
    } catch (e) {
      console.error("speech failed", model, e instanceof Error ? e.message : e);
    }
  }
  return new Response("Voice isn't available right now", { status: 503 });
}

/** Say things the way Brian would: tag 4145 is "forty-one forty-five", $B is "dollar B", lb is pounds. */
function speakable(s: string) {
  return s
    .replace(/\$([A-Z]{1,2})\b/g, "dollar $1")
    .replace(/\$(\d[\d,]*)/g, "$1 dollars")
    .replace(/\b(\d{1,4}(?:,\d{3})*) ?lbs?\b/gi, "$1 pounds")
    .replace(/(?<![\d,.$])\b(\d{2})(\d{2})\b(?![\d,.])/g, (m, a: string, b: string) => {
      const n = Number(m);
      if (n >= 1900 && n <= 2099) return m;          // years stay years
      if (b === "00") return `${a} hundred`;
      return `${a} ${b.startsWith("0") ? "oh " + b[1] : b}`; // 4145 → "41 45", 3207 → "32 oh 7"
    })
    .replace(/[*_#`]/g, "");
}
