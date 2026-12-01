"use client";
import { useEffect, useRef, useState } from "react";
import { Headphones, Mic } from "lucide-react";
import { chime, getVoicePref, keepAwake, setVoicePref, speak as say, stopSpeaking, unlockAudio, watchForSilence, type VoicePref } from "@/lib/speech";
import { supabase } from "@/lib/supabase/client";
import { trackEvent } from "@/lib/usage";

import { AskCards, AskChart, AskTable, ChangeCards, RecordsCard, type Block, type Card, type Change } from "@/components/AskBlocks";

type Msg = { role: "user" | "assistant"; content: string; cards?: Card[]; blocks?: Block[]; changes?: Change[] };

type SR = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
type Voice = "idle" | "listening" | "transcribing";

export default function Ask(_props: { name?: string | null }) { void _props;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<Voice>("idle");
  const listening = voice === "listening";
  const [note, setNote] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [voicePref, setVoicePrefState] = useState<VoicePref>("doug");
  useEffect(() => { setVoicePrefState(getVoicePref()); }, []);
  const pickVoice = (v: VoicePref) => { setVoicePrefState(v); setVoicePref(v); unlockAudio(); if (v !== "off") say(v === "doug" ? "Doug here." : "Betty here.", v); else stopSpeaking(); };
  // Hands-free: after each answer is read out, it listens again on its own and sends when he stops talking.
  const [hands, setHandsState] = useState(false);
  const handsRef = useRef(false);
  const setHands = (on: boolean) => { handsRef.current = on; setHandsState(on); keepAwake(on); };
  const vadStop = useRef<(() => void) | null>(null);
  const micRef = useRef<() => void>(() => {});
  const [speaking, setSpeaking] = useState(false);
  const starting = useRef(false);
  const rec = useRef<SR | null>(null);
  const heard = useRef("");
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { if (msgs.length) bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  async function ask(q: string, via: "voice" | "typed" = "typed") {
    if (!q.trim() || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: q.trim() }];
    setMsgs(next); setText(""); setBusy(true); setStage(0);
    const t0 = Date.now();
    const stageTimer = setInterval(() => setStage(Math.floor((Date.now() - t0) / 30000)), 1000);
    let answer: Msg;
    try {
      const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(195000),
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }) });
      const j = await r.json().catch(() => null);
      if (j?.text) answer = { role: "assistant", content: j.text, cards: j.cards, blocks: j.blocks, changes: j.changes };
      else {
        answer = { role: "assistant", content: r.status === 504 ? TOO_LONG : "Sorry, something went wrong. Try asking again." };
        logFailure(q, next, r.status === 504 ? "timeout" : "error", `HTTP ${r.status}`, (Date.now() - t0) / 1000);
      }
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      answer = { role: "assistant", content: timedOut ? TOO_LONG : "I couldn't get an answer just now. Check your connection and try again." };
      if (timedOut) logFailure(q, next, "timeout", "No answer from the server within 195 seconds", (Date.now() - t0) / 1000);
    } finally { clearInterval(stageTimer); setBusy(false); setStage(0); }
    trackEvent("ask", { mode: via, ok: answer.content !== TOO_LONG && !/^(Sorry|I couldn't get)/.test(answer.content), seconds: (Date.now() - t0) / 1000 });
    setMsgs([...next, answer]);
    const voice = handsRef.current && voicePref === "off" ? "doug" : voicePref; // hands-free always talks back
    if (answer.content && voice !== "off") { setSpeaking(true); await say(answer.content, voice); setSpeaking(false); }
    if (handsRef.current) setTimeout(() => { if (handsRef.current && !recorder.current && !starting.current) micRef.current(); }, 250);
  }

  // Voice: record the audio (works on iPhone home-screen apps too) and transcribe it on our server.
  // Where the browser has live speech recognition, the words also appear in the box as he talks.
  async function mic() {
    if (voice === "transcribing" || busy) return;
    if (voice === "listening") { stopAndSend(); return; }
    setNote(null); setText(""); heard.current = "";
    stopSpeaking(); setSpeaking(false); unlockAudio();
    starting.current = true;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { starting.current = false; setNote("Voice isn't available here. Type it instead."); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(s, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      recorder.current = r;
      r.start(250);
      setVoice("listening");
      starting.current = false;
      autoStop.current = setTimeout(() => stopAndSend(), 90_000);
      if (handsRef.current) {
        chime("up");
        vadStop.current = watchForSilence(s, {
          onDone: () => stopAndSend(),
          onIdle: () => { cancelListening(); setHands(false); chime("down"); setNote("Hands-free paused: I didn't hear anything. Tap the button to keep going."); },
        });
      }
    } catch {
      starting.current = false;
      setNote("I need permission to use the microphone. Allow it in your phone's settings for this app, or type it instead.");
      return;
    }
    // Live words in the box, where supported (a bonus; the recording is what we rely on).
    try {
      const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
      const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
      // Phones only allow one thing to use the microphone at a time, so live words are a computer-only bonus.
      const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
      if (Ctor && !phone) {
        const sr = new Ctor();
        sr.lang = "en-US"; sr.interimResults = true; sr.continuous = true;
        sr.onresult = (e) => { heard.current = Array.from(e.results).map((x) => x[0].transcript).join(" "); setText(heard.current); };
        sr.onerror = () => {}; sr.onend = () => {};
        sr.start(); rec.current = sr;
      }
    } catch { /* live text is optional */ }
  }

  // Hands-free gave up waiting: stop the mic without sending anything.
  function cancelListening() {
    vadStop.current?.(); vadStop.current = null;
    if (autoStop.current) clearTimeout(autoStop.current);
    try { rec.current?.stop(); } catch { /* ignore */ }
    rec.current = null;
    const r = recorder.current; recorder.current = null;
    if (r) { r.onstop = () => stream.current?.getTracks().forEach((t) => t.stop()); try { r.stop(); } catch { /* ignore */ } }
    else stream.current?.getTracks().forEach((t) => t.stop());
    setVoice("idle");
  }

  function stopAndSend() {
    vadStop.current?.(); vadStop.current = null;
    if (handsRef.current) chime("down");
    if (autoStop.current) clearTimeout(autoStop.current);
    try { rec.current?.stop(); } catch { /* ignore */ }
    rec.current = null;
    const r = recorder.current;
    if (!r) { setVoice("idle"); return; }
    setVoice("transcribing");
    r.onstop = async () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
      recorder.current = null;
      let q = ""; let problem: string | null = null;
      try {
        const res = await fetch("/api/transcribe", { method: "POST", headers: { "Content-Type": blob.type }, body: blob, signal: AbortSignal.timeout(60_000) });
        const j = await res.json().catch(() => ({}));
        q = (j.text ?? "").trim();
        if (!q && j.error) problem = j.error;
      } catch { problem = "I couldn't hear that clearly. Try again, or type it instead."; }
      if (!q) q = heard.current.trim();
      setVoice("idle");
      if (q && handsRef.current && /^\W*(that'?s (all|it)|that is all|we'?re done|i'?m done|stop listening|goodbye|bye)\b/i.test(q)) {
        setHands(false); setText(""); say("Okay. Talk to you later.", voicePref === "off" ? "doug" : voicePref); return;
      }
      if (q) { setText(q); ask(q, "voice"); }
      else if (handsRef.current) setTimeout(() => { if (!recorder.current && !starting.current) micRef.current(); }, 300);
      else { trackEvent("ask_voice_missed", { mode: "voice", ok: false }); setNote(problem ?? "I didn't catch anything. Tap the button and try again."); }
    };
    try { r.stop(); } catch { setVoice("idle"); }
  }

  micRef.current = mic;
  function toggleHands() {
    unlockAudio();
    if (hands) { setHands(false); cancelListening(); stopSpeaking(); setSpeaking(false); chime("down"); return; }
    setHands(true); setNote(null);
    if (voice === "idle" && !busy) mic();
  }
  const voicePicker = (big: boolean) => (
    <div className={`flex flex-wrap items-center gap-2 ${big ? "justify-center" : ""}`}>
      <span className={`text-stone-600 ${big ? "" : "text-sm"}`}>Voice</span>
      <div className="inline-flex rounded-lg bg-stone-100 p-0.5">
        {(["doug", "betty", "off"] as const).map((v) => (
          <button key={v} type="button" onClick={() => pickVoice(v)} className={`rounded-md px-3 font-semibold ${big ? "py-1.5 text-[15px]" : "py-1 text-sm"} ${voicePref === v ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"}`}>
            {v === "doug" ? "Doug" : v === "betty" ? "Betty" : "Off"}
          </button>))}
      </div>
      <button type="button" onClick={toggleHands} className={`inline-flex items-center gap-1.5 rounded-lg px-3 font-semibold ring-1 ring-inset ${big ? "py-1.5 text-[15px]" : "py-1 text-sm"} ${hands ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-stone-700 ring-stone-200"}`}>
        <Headphones className="h-4 w-4" />Hands-free {hands ? "on" : "off"}
      </button>
    </div>
  );
  const handsBanner = hands && (
    <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-[15px] text-emerald-900 ring-1 ring-emerald-200">
      <Headphones className="h-5 w-5 shrink-0" />
      <span className="flex-1">{listening ? "Listening… just talk. It sends when you stop." : voice === "transcribing" ? "Got it…" : busy ? "Working on it…" : speaking ? "Talking… tap the mic to cut in." : "Hands-free is on."} <span className="text-emerald-700">Say &ldquo;that&apos;s all&rdquo; to stop.</span></span>
      <button type="button" onClick={toggleHands} className="rounded-lg bg-white px-3 py-1 text-sm font-semibold ring-1 ring-emerald-300">Stop</button>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1800px] flex min-h-[calc(100dvh-164px)] flex-col md:min-h-dvh px-4 md:px-5 py-6 md:py-8">
      {msgs.length > 0 && <div className="flex-1 space-y-4 py-4">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            <div className={`inline-block max-w-full rounded-2xl px-4 py-3 text-lg ${m.role === "user" ? "bg-stone-900 text-white" : "border border-stone-200 bg-white"}`}>{m.content}</div>
            {m.changes && m.changes.length > 0 && <div className="mt-3 text-left"><ChangeCards changes={m.changes} /></div>}
            {m.blocks?.map((b, j) => <div key={j} className="mt-3 text-left">{b.type === "table" ? <AskTable b={b} /> : b.type === "records" ? <RecordsCard b={b} /> : <AskChart b={b} />}</div>)}
            {m.cards && m.cards.length > 0 && <div className="mt-3 text-left"><AskCards cards={m.cards} /></div>}
          </div>
        ))}
        {busy && <Thinking stage={stage} />}
        <div ref={bottom} />
      </div>}
      {msgs.length === 0 ? (
        <div className="my-auto space-y-4 py-6">
          <button onClick={mic} disabled={busy || voice === "transcribing"}
            className={`flex h-28 w-full items-center justify-center gap-3 rounded-3xl text-2xl font-semibold text-white shadow-lg transition ${listening ? "animate-pulse bg-red-600 shadow-red-600/30" : "bg-brand-600 shadow-brand-600/25 hover:bg-brand-700"} disabled:opacity-80`}>
            {listening ? "Listening / Tap to Send" : voice === "transcribing" ? <>Transcribing<span className="thinking-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></> : <><Mic className="h-8 w-8" />Tap and Talk</>}
          </button>
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input className="input min-h-14 text-lg" placeholder={listening ? "Your words will show up here…" : "Or type a question or a change"} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" />
          </form>
          {note && <p className="text-center text-[15px] text-brand-700">{note}</p>}
          {voicePicker(true)}
          {handsBanner}
        </div>
      ) : (
        <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] -mx-4 border-t border-stone-200/70 bg-[var(--bg)]/95 px-4 pb-3 pt-3 backdrop-blur md:bottom-0">
          {handsBanner && <div className="mb-2">{handsBanner}</div>}
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input className="input min-h-14 min-w-0 flex-1 rounded-lg px-5 text-lg" placeholder={listening ? "Listening…" : voice === "transcribing" ? "Transcribing…" : "Say or type more"} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="button" onClick={mic} disabled={busy || voice === "transcribing"} aria-label={listening ? "Tap to Send" : "Tap and Talk"}
              className={`flex h-14 shrink-0 items-center justify-center rounded-lg font-semibold text-white shadow-lg transition ${listening ? "animate-pulse bg-red-600 px-5" : "w-14 bg-brand-600 hover:bg-brand-700"} disabled:opacity-70`}>
              {listening ? "Tap to Send" : <Mic className="h-6 w-6" />}
            </button>
          </form>
          {note && <p className="mt-2 text-sm text-brand-700">{note}</p>}
          <div className="mt-2 flex items-center justify-between text-sm text-stone-500">
            {voicePicker(false)}
            <button type="button" className="font-medium underline" onClick={() => { setMsgs([]); stopSpeaking(); setSpeaking(false); window.scrollTo(0, 0); }}>Start over</button>
          </div>
        </div>
      )}
    </div>
  );
}

const TOO_LONG = "Sorry, that took me too long to figure out. Can you ask me a simpler question?";

// Logged so the nightly review can fix whatever the assistant couldn't handle (the server logs its own failures too).
async function logFailure(question: string, convo: Msg[], outcome: "timeout" | "error", detail: string, seconds: number) {
  try {
    const sb = supabase();
    const { data } = await sb.auth.getUser();
    await sb.from("assistant_log").insert({ asked_by: data.user?.email ?? null, question, conversation: convo.map(({ role, content }) => ({ role, content })), outcome, detail: `[from the phone/browser] ${detail}`, seconds: Math.round(seconds) });
  } catch { /* never block the answer on logging */ }
}

const STAGES = ["Pulling that up", "Doing some more digging", "Crunching the numbers", "Sorry, still thinking", "Almost there, hang tight", "Still working on it"];

function Thinking({ stage }: { stage: number }) {
  return (
    <div className="flex items-baseline gap-0.5 text-lg text-stone-500" role="status" aria-live="polite">
      <span>{STAGES[Math.min(stage, STAGES.length - 1)]}</span>
      <span className="thinking-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
    </div>
  );
}
