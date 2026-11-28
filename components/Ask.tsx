"use client";
import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { supabase } from "@/lib/supabase/client";

import { AskCards, AskChart, AskTable, type Block, type Card } from "@/components/AskBlocks";

type Msg = { role: "user" | "assistant"; content: string; cards?: Card[]; blocks?: Block[] };

type SR = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export default function Ask(_props: { name?: string | null }) { void _props;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [speak, setSpeak] = useState(true);
  const rec = useRef<SR | null>(null);
  const heard = useRef("");
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { if (msgs.length) bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  async function ask(q: string) {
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
      if (j?.text) answer = { role: "assistant", content: j.text, cards: j.cards, blocks: j.blocks };
      else {
        answer = { role: "assistant", content: r.status === 504 ? TOO_LONG : "Sorry, something went wrong. Try asking again." };
        logFailure(q, next, r.status === 504 ? "timeout" : "error", `HTTP ${r.status}`, (Date.now() - t0) / 1000);
      }
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      answer = { role: "assistant", content: timedOut ? TOO_LONG : "I couldn't get an answer just now. Check your connection and try again." };
      if (timedOut) logFailure(q, next, "timeout", "No answer from the server within 195 seconds", (Date.now() - t0) / 1000);
    } finally { clearInterval(stageTimer); setBusy(false); setStage(0); }
    setMsgs([...next, answer]);
    if (speak && answer.content && "speechSynthesis" in window) { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(answer.content)); }
  }

  function mic() {
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) { alert("Voice isn't available in this browser. Type your question instead."); return; }
    if (listening) { rec.current?.stop(); return; }
    window.speechSynthesis?.cancel();
    const r = new Ctor();
    r.lang = "en-US"; r.interimResults = true; r.continuous = false;
    heard.current = "";
    r.onresult = (e) => { heard.current = Array.from(e.results).map((x) => x[0].transcript).join(" "); setText(heard.current); };
    r.onend = () => { setListening(false); if (heard.current.trim()) ask(heard.current); };
    r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-164px)] max-w-3xl flex-col p-4 md:min-h-[calc(100dvh-64px)]">
      {msgs.length > 0 && <div className="flex-1 space-y-4 py-4">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            <div className={`inline-block max-w-full rounded-2xl px-4 py-3 text-lg ${m.role === "user" ? "bg-stone-900 text-white" : "border border-stone-200 bg-white"}`}>{m.content}</div>
            {m.blocks?.map((b, j) => <div key={j} className="mt-3 text-left">{b.type === "table" ? <AskTable b={b} /> : <AskChart b={b} />}</div>)}
            {m.cards && m.cards.length > 0 && <div className="mt-3 text-left"><AskCards cards={m.cards} /></div>}
          </div>
        ))}
        {busy && <Thinking stage={stage} />}
        <div ref={bottom} />
      </div>}
      {msgs.length === 0 ? (
        <div className="my-auto space-y-4 py-6">
          <button onClick={mic} disabled={busy}
            className={`flex h-28 w-full items-center justify-center gap-3 rounded-3xl text-2xl font-semibold text-white shadow-lg transition ${listening ? "animate-pulse bg-red-600 shadow-red-600/30" : "bg-brand-600 shadow-brand-600/25 hover:bg-brand-700"}`}>
            <Mic className="h-8 w-8" />{listening ? "Listening… tap to stop" : "Tap and ask"}
          </button>
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input className="input min-h-14 text-lg" placeholder="Or type a question" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" />
          </form>
          <label className="flex items-center justify-center gap-2 text-stone-600"><input type="checkbox" className="h-5 w-5" checked={speak} onChange={(e) => setSpeak(e.target.checked)} /> Read answers out loud</label>
        </div>
      ) : (
        <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] -mx-4 border-t border-stone-200/70 bg-[var(--bg)]/95 px-4 pb-3 pt-3 backdrop-blur md:bottom-0">
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input className="input min-h-14 flex-1 rounded-full px-5 text-lg" placeholder={listening ? "Listening…" : "Ask a follow-up"} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="button" onClick={mic} disabled={busy} aria-label={listening ? "Stop listening" : "Tap and ask"}
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white shadow-lg transition ${listening ? "animate-pulse bg-red-600" : "bg-brand-600 hover:bg-brand-700"}`}>
              <Mic className="h-6 w-6" />
            </button>
          </form>
          <div className="mt-2 flex items-center justify-between text-sm text-stone-500">
            <label className="flex items-center gap-2"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} /> Read answers out loud</label>
            <button type="button" className="font-medium underline" onClick={() => { setMsgs([]); window.speechSynthesis?.cancel(); window.scrollTo(0, 0); }}>Start over</button>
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
