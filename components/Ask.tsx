"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, PhoneOff } from "lucide-react";
import type { Conversation as LiveConversation } from "@elevenlabs/client";
import { chime, getVoicePref, keepAwake, setVoicePref, speak as say, speechMeter, stopSpeaking, unlockAudio, type VoicePref } from "@/lib/speech";
import { VOICES } from "@/lib/voices";
import { supabase } from "@/lib/supabase/client";
import { trackEvent } from "@/lib/usage";

import { announceRecords, AskCards, AskChart, AskTable, ChangeCards, ChoicesCard, RecordsCard, type Block, type Card, type Change } from "@/components/AskBlocks";

type Msg = { role: "user" | "assistant"; content: string; cards?: Card[]; blocks?: Block[]; changes?: Change[]; fresh?: boolean };
type Live = "off" | "connecting" | "on";
type Rec = "idle" | "recording" | "transcribing";

/* The Voice screen. One tap starts a live conversation (ElevenLabs): Brian just talks, Doug or Betty talks back,
   he can cut in any time, and everything said shows up here as text, with tables, records to approve, choices
   to tap and Undo cards under the answers. Typing works the same way during a conversation, or on its own.
   If the live service can't be reached, the button falls back to recording one question at a time. */
export default function Ask({ name }: { name?: string | null }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [voicePref, setVoicePrefState] = useState<VoicePref>("doug");
  useEffect(() => { setVoicePrefState(getVoicePref()); }, []);
  const pickVoice = (v: VoicePref) => { setVoicePrefState(v); setVoicePref(v); unlockAudio(); if (v !== "off") say(v === "doug" ? "Doug here." : "Betty here.", v); else stopSpeaking(); };

  // Live conversation
  const [live, setLive] = useState<Live>("off");
  const [talking, setTalking] = useState(false); // the agent is speaking
  const conv = useRef<LiveConversation | null>(null);
  const lastSaid = useRef("");
  const [liveBroken, setLiveBroken] = useState(false);
  // What the live agent is doing between Brian talking and the answer showing up ("Thinking", "Pulling that up").
  const [working, setWorking] = useState<string | null>(null);
  const inFlight = useRef(0);

  // One-question-at-a-time fallback recording
  const [rec, setRec] = useState<Rec>("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const meter = useRef<ReturnType<typeof speechMeter> | null>(null);
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { if (msgs.length) bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);
  useEffect(() => () => { conv.current?.endSession().catch(() => {}); keepAwake(false); }, []);

  /* ---------- putting things in the thread ---------- */
  const addUser = (content: string) => setMsgs((cur) => [...cur, { role: "user", content }]);
  // Tables, cards and records from a lookup go under the answer that follows them.
  function attach(extra: { cards?: Card[]; blocks?: Block[]; changes?: Change[] }) {
    if (!extra.cards?.length && !extra.blocks?.length && !extra.changes?.length) return;
    setMsgs((cur) => {
      const last = cur[cur.length - 1];
      const merged = (m: Msg): Msg => ({ ...m, fresh: true,
        cards: [...(m.cards ?? []), ...(extra.cards ?? [])].filter((c, i, a) => a.findIndex((x) => x.href === c.href) === i).slice(0, 12),
        blocks: [...(m.blocks ?? []), ...(extra.blocks ?? [])], changes: [...(m.changes ?? []), ...(extra.changes ?? [])] });
      if (last?.role === "assistant" && last.fresh) return [...cur.slice(0, -1), merged(last)];
      return [...cur, merged({ role: "assistant", content: "" })];
    });
  }
  function addAgentText(t: string) {
    setMsgs((cur) => {
      const last = cur[cur.length - 1];
      if (last?.role === "assistant" && last.fresh) {
        const { cards, blocks, changes } = last;
        const before = last.content ? [...cur.slice(0, -1), { role: "assistant" as const, content: last.content }] : cur.slice(0, -1);
        return [...before, { role: "assistant", content: t, cards, blocks, changes }];
      }
      return [...cur, { role: "assistant", content: t }];
    });
  }

  /* ---------- live conversation ---------- */
  // Get the conversation link and voice library ready as soon as Voice opens, so a tap connects right away.
  // Links are good for about 15 minutes, so a fresh one is fetched every 9 minutes while the screen is open.
  const prepared = useRef<{ at: number; p: Promise<Session> } | null>(null);
  const prepare = () => { prepared.current = { at: Date.now(), p: fetchSession() }; prepared.current.p.catch(() => { prepared.current = null; }); };
  useEffect(() => {
    import("@elevenlabs/client").catch(() => {});
    prepare(); warmTools();
    const t = setInterval(() => { if (!conv.current && document.visibilityState === "visible") { prepare(); warmTools(); } }, 9 * 60_000);
    return () => clearInterval(t);
  }, []);
  function takeSession() {
    const ready = prepared.current && Date.now() - prepared.current.at < 10 * 60_000 ? prepared.current.p : fetchSession();
    prepared.current = null;
    return ready;
  }

  async function startLive() {
    if (live !== "off") return;
    setNote(null); stopSpeaking(); unlockAudio();
    setLive("connecting");
    const session = takeSession();
    session.catch(() => {}); // handled below; this just keeps a mic "no" from leaving a stray error
    try {
      // Ask for the microphone (so a "no" gets a plain message) while the link and voice library load.
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
    } catch {
      setLive("off");
      setNote("I need permission to use the microphone. Allow it in your phone's settings for this app, or type it instead.");
      return;
    }
    try {
      const [j, { Conversation }] = await Promise.all([session, import("@elevenlabs/client")]);
      const voice = voicePref === "betty" ? "betty" : "doug";
      const tools: Record<string, (p: Record<string, unknown>) => Promise<string>> =
        Object.fromEntries((j.tools as string[]).map((n) => [n, (p: Record<string, unknown>) => runTool(n, p)]));
      const common = {
        dynamicVariables: { today: j.today, user_name: name?.split(" ")[0] ?? "Brian" },
        overrides: { tts: { voiceId: VOICES[voice].id }, agent: { firstMessage: `Hey, it's ${VOICES[voice].label}.` } },
        clientTools: tools,
        onConnect: () => { setLive("on"); keepAwake(true); chime("up"); trackEvent("ask", { mode: "live", ok: true, seconds: 0 }); },
        onDisconnect: () => { conv.current = null; prepare(); inFlight.current = 0; setWorking(null); setLive("off"); setTalking(false); keepAwake(false); chime("down"); },
        onModeChange: ({ mode }: { mode: string }) => setTalking(mode === "speaking"),
        onMessage: ({ message, source }: { message: string; source: string }) => {
          const t = (message ?? "").trim();
          if (!t || /^[.\s…]*$/.test(t)) return; // silence never becomes a bubble
          if (source === "user") { lastSaid.current = t; addUser(t); setWorking("Thinking"); }
          else { addAgentText(t); setWorking(inFlight.current ? workingLabel : null); }
        },
        onError: (m: string) => { console.error("live voice", m); setNote("The conversation hit a snag. Tap to start again."); },
      } satisfies Partial<Parameters<typeof Conversation.startSession>[0]>;
      // WebRTC has the phone's own echo cancellation, so Doug/Betty coming out of the speaker isn't heard as Brian talking.
      // If it can't connect, fall back to the WebSocket link.
      try {
        if (!j.conversation_token) throw new Error("no WebRTC token");
        conv.current = await Conversation.startSession({ ...common, conversationToken: j.conversation_token, connectionType: "webrtc" });
      } catch (err) {
        console.warn("webrtc failed, using websocket", err);
        conv.current = await Conversation.startSession({ ...common, signedUrl: j.signed_url, connectionType: "websocket" });
      }
    } catch (e) {
      console.error("live voice failed to start", e);
      conv.current = null; setLive("off"); setLiveBroken(true);
      setNote("Live conversation isn't available right now, so the button records one question at a time. Tap it, talk, then tap again to send.");
      logFailure("(live conversation start)", [], "error", e instanceof Error ? e.message : String(e), 0);
    }
  }

  async function endLive() { try { await conv.current?.endSession(); } catch { /* already closed */ } }

  async function runTool(name: string, params: Record<string, unknown>): Promise<string> {
    inFlight.current++; setWorking(toolLabel(name));
    try {
      const r = await fetch("/api/voice/tool", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(58_000),
        body: JSON.stringify({ name, params, said: lastSaid.current }) });
      const j = await r.json().catch(() => null);
      if (!j) return JSON.stringify({ error: `The app didn't answer (HTTP ${r.status}).` });
      attach({ cards: j.cards, blocks: j.blocks, changes: j.changes });
      announceRecords(j.records_updates);
      return j.result ?? JSON.stringify({ error: j.error ?? "No result" });
    } catch { return JSON.stringify({ error: "The app took too long to answer. Tell Brian to try again." }); }
    finally { inFlight.current = Math.max(0, inFlight.current - 1); if (!inFlight.current) setWorking("Thinking"); }
  }

  /* ---------- typed questions (and the fallback recorder) ---------- */
  async function ask(q: string, via: "voice" | "typed" = "typed", shown?: string) {
    if (!q.trim() || busy) return;
    if (conv.current) { // in a conversation: typing goes to the same conversation
      lastSaid.current = q.trim(); addUser((shown ?? q).trim()); setText(""); setWorking("Thinking");
      conv.current.sendUserMessage(q.trim());
      return;
    }
    const next: Msg[] = [...msgs.map((m) => ({ ...m, fresh: undefined })), { role: "user", content: (shown ?? q).trim() }];
    const forModel = [...next.slice(0, -1), { role: "user" as const, content: q.trim() }];
    setMsgs(next); setText(""); setBusy(true); setStage(0);
    const t0 = Date.now();
    const stageTimer = setInterval(() => setStage(Math.floor((Date.now() - t0) / 30000)), 1000);
    let answer: Msg;
    try {
      const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(195000),
        body: JSON.stringify({ messages: forModel.map(({ role, content }) => ({ role, content })) }) });
      const j = await r.json().catch(() => null);
      if (j?.text) { answer = { role: "assistant", content: j.text, cards: j.cards, blocks: j.blocks, changes: j.changes }; announceRecords(j.records_updates); }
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
    if (answer.content && voicePref !== "off") await say(answer.content, voicePref);
  }

  async function recordOnce() {
    if (rec === "transcribing" || busy) return;
    if (rec === "recording") { sendRecording(); return; }
    setNote(null); stopSpeaking(); unlockAudio();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(s, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      recorder.current = r; r.start(250);
      meter.current = speechMeter(s);
      setRec("recording");
      autoStop.current = setTimeout(() => sendRecording(), 90_000);
    } catch { setNote("I need permission to use the microphone. Allow it in your phone's settings for this app, or type it instead."); }
  }
  function sendRecording() {
    if (autoStop.current) clearTimeout(autoStop.current);
    const r = recorder.current; if (!r) { setRec("idle"); return; }
    const spoke = meter.current?.heard() ?? true; meter.current?.stop(); meter.current = null;
    r.onstop = async () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      recorder.current = null;
      if (!spoke) { setRec("idle"); return; } // tapped with nothing said: as if it never happened
      setRec("transcribing");
      const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
      let q = "";
      try {
        const res = await fetch("/api/transcribe", { method: "POST", headers: { "Content-Type": blob.type }, body: blob, signal: AbortSignal.timeout(60_000) });
        const j = await res.json().catch(() => ({}));
        q = (j.text ?? "").trim();
        if (!q && j.error) setNote(j.error);
      } catch { setNote("I couldn't hear that clearly. Try again, or type it instead."); }
      setRec("idle");
      if (q) ask(q, "voice");
    };
    try { r.stop(); } catch { setRec("idle"); }
  }

  const tapTalk = () => (liveBroken ? recordOnce() : startLive());
  const pick = (reply: string, label: string) => ask(reply, conv.current ? "voice" : "typed", label);
  const who = voicePref === "betty" ? "Betty" : "Doug";

  /* ---------- pieces ---------- */
  const voicePicker = (big: boolean) => (
    <div className={`flex flex-wrap items-center gap-2 ${big ? "justify-center" : ""}`}>
      <span className={`text-stone-600 ${big ? "" : "text-sm"}`}>Voice</span>
      <div className="inline-flex rounded-lg bg-stone-100 p-0.5">
        {(["doug", "betty", "off"] as const).map((v) => (
          <button key={v} type="button" disabled={live !== "off"} onClick={() => pickVoice(v)} className={`rounded-md px-3 font-semibold disabled:opacity-60 ${big ? "py-1.5 text-[15px]" : "py-1 text-sm"} ${voicePref === v ? "bg-white text-stone-900 shadow-sm" : "text-stone-500"}`}>
            {v === "doug" ? "Doug" : v === "betty" ? "Betty" : "Off"}
          </button>))}
      </div>
    </div>
  );
  const livePanel = live !== "off" && (
    <div className="flex items-center gap-3 rounded-2xl bg-stone-900 px-4 py-3 text-white shadow-lg">
      <span className="relative flex h-4 w-4 shrink-0">
        {live === "on" && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${talking ? "bg-sky-400" : "bg-emerald-400"}`} />}
        <span className={`relative inline-flex h-4 w-4 rounded-full ${live === "connecting" ? "bg-stone-400" : talking ? "bg-sky-400" : "bg-emerald-400"}`} />
      </span>
      <div className="min-w-0 flex-1 text-[15px] leading-snug">
        {live === "connecting" ? "Connecting…" : talking ? <>{who} is talking. <span className="text-stone-300">Just talk to cut in.</span></> : <>Listening. <span className="text-stone-300">Just talk, or say &ldquo;that&apos;s all.&rdquo;</span></>}
      </div>
      <button type="button" onClick={endLive} className="flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-red-600 px-4 text-base font-semibold hover:bg-red-700">
        <PhoneOff className="h-5 w-5" />End
      </button>
    </div>
  );
  const recLabel = rec === "recording" ? "Listening / Tap to Send" : rec === "transcribing" ? "Transcribing…" : null;

  return (
    <div className="mx-auto w-full max-w-[1800px] flex min-h-[calc(100dvh-164px)] flex-col md:min-h-dvh px-4 md:px-5 py-6 md:py-8">
      {msgs.length > 0 && <div className="flex-1 space-y-4 py-4">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            {m.content && <div className={`inline-block max-w-full rounded-2xl px-4 py-3 text-lg ${m.role === "user" ? "bg-stone-900 text-white" : "border border-stone-200 bg-white"}`}>{m.content}</div>}
            {m.changes && m.changes.length > 0 && <div className="mt-3 text-left"><ChangeCards changes={m.changes} /></div>}
            {m.blocks?.map((b, j) => <div key={j} className="mt-3 text-left">
              {b.type === "table" ? <AskTable b={b} /> : b.type === "records" ? <RecordsCard b={b} /> : b.type === "choices" ? <ChoicesCard b={b} onPick={pick} /> : <AskChart b={b} />}
            </div>)}
            {m.cards && m.cards.length > 0 && <div className="mt-3 text-left"><AskCards cards={m.cards} /></div>}
          </div>
        ))}
        {busy && <Thinking stage={stage} />}
        {!busy && live === "on" && working && <Thinking label={working} />}
        <div ref={bottom} />
      </div>}
      {msgs.length === 0 && live === "off" ? (
        <div className="my-auto space-y-4 py-6">
          <button onClick={tapTalk} disabled={busy || rec === "transcribing"}
            className={`flex h-28 w-full flex-col items-center justify-center rounded-3xl text-2xl font-semibold text-white shadow-lg transition ${rec === "recording" ? "animate-pulse bg-red-600 shadow-red-600/30" : "bg-brand-600 shadow-brand-600/25 hover:bg-brand-700"} disabled:opacity-80`}>
            {recLabel ?? <><span className="flex items-center gap-3"><Mic className="h-8 w-8" />Tap and Talk</span>
              {!liveBroken && <span className="mt-1 text-sm font-normal text-white/80">Starts a conversation. Tap End when you&apos;re done.</span>}</>}
          </button>
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input className="input min-h-14 text-lg" placeholder="Or type a question or a change" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" />
          </form>
          {note && <p className="text-center text-[15px] text-brand-700">{note}</p>}
          {voicePicker(true)}
        </div>
      ) : (
        <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] -mx-4 space-y-2 border-t border-stone-200/70 bg-[var(--bg)]/95 px-4 pb-3 pt-3 backdrop-blur md:bottom-0">
          {livePanel}
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input className="input min-h-14 min-w-0 flex-1 rounded-lg px-5 text-lg" placeholder={live === "on" ? "Or type here" : rec === "recording" ? "Listening…" : "Say or type more"} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" />
            {live === "off" && <button type="button" onClick={tapTalk} disabled={busy || rec === "transcribing"} aria-label={recLabel ?? "Start a conversation"}
              className={`flex h-14 shrink-0 items-center justify-center rounded-lg font-semibold text-white shadow-lg transition ${rec === "recording" ? "animate-pulse bg-red-600 px-5" : "w-14 bg-brand-600 hover:bg-brand-700"} disabled:opacity-70`}>
              {rec === "recording" ? "Tap to Send" : <Mic className="h-6 w-6" />}
            </button>}
          </form>
          {note && <p className="text-sm text-brand-700">{note}</p>}
          <div className="flex items-center justify-between text-sm text-stone-500">
            {voicePicker(false)}
            {live === "off" && <button type="button" className="font-medium underline" onClick={() => { setMsgs([]); stopSpeaking(); window.scrollTo(0, 0); }}>Start over</button>}
          </div>
        </div>
      )}
    </div>
  );
}

type Session = { signed_url: string; conversation_token: string | null; tools: string[]; today: string };
function warmTools() { fetch("/api/voice/tool", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "__warm" }) }).catch(() => {}); }
async function fetchSession(): Promise<Session> {
  const r = await fetch("/api/voice/session", { signal: AbortSignal.timeout(30_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.signed_url) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j as Session;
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

// workingLabel: what to keep showing when Doug's "let me pull that up" arrives while a lookup is still running.
const workingLabel = "Pulling that up";
function toolLabel(name: string) {
  if (/^(log_|approve_|move_|add_|set_|update_|undo_)/.test(name)) return "Saving that";
  if (/^(show_|offer_|open_)/.test(name)) return "Putting it on your screen";
  return workingLabel;
}

function Thinking({ stage = 0, label }: { stage?: number; label?: string }) {
  return (
    <div className="flex items-baseline gap-0.5 text-lg text-stone-500" role="status" aria-live="polite">
      <span>{label ?? STAGES[Math.min(stage, STAGES.length - 1)]}</span>
      <span className="thinking-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
    </div>
  );
}
