"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";

import { AskCards, AskChart, AskTable, type Block, type Card } from "@/components/AskBlocks";

type Msg = { role: "user" | "assistant"; content: string; cards?: Card[]; blocks?: Block[] };

type SR = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export default function Ask({ name }: { name?: string | null }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [speak, setSpeak] = useState(true);
  const rec = useRef<SR | null>(null);
  const heard = useRef("");
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { if (msgs.length) bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  async function ask(q: string) {
    if (!q.trim() || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: q.trim() }];
    setMsgs(next); setText(""); setBusy(true); setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 15000);
    let answer: Msg;
    try {
      const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(150000),
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }) });
      const j = await r.json().catch(() => null);
      answer = j?.text ? { role: "assistant", content: j.text, cards: j.cards, blocks: j.blocks }
        : { role: "assistant", content: r.status === 504 ? "That one took too long. Try asking it a simpler way, or one part at a time." : "Sorry, something went wrong. Try asking again." };
    } catch {
      answer = { role: "assistant", content: "I couldn't get an answer just now. Check your connection and try again." };
    } finally { clearTimeout(slowTimer); setBusy(false); setSlow(false); }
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
    <div className="mx-auto flex min-h-[calc(100dvh-144px)] max-w-3xl flex-col p-4 md:min-h-[calc(100dvh-64px)]">
      {msgs.length === 0 && (
        <div className="space-y-3">
          <div className="pt-2">
            <p className="text-sm font-medium text-stone-500">{(() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; })()}{name ? `, ${name.split(" ")[0]}` : ""}</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">What do you want to know?</h1>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/people" className="card py-7 text-center text-xl font-semibold transition hover:border-stone-300 hover:shadow-md">People</Link>
            <Link href="/history" className="card py-7 text-center text-xl font-semibold transition hover:border-stone-300 hover:shadow-md">Sales</Link>
            <Link href="/reports#unpaid" className="card py-7 text-center text-xl font-semibold transition hover:border-stone-300 hover:shadow-md">Who owes</Link>
            <Link href="/sale" className="card py-7 text-center text-xl font-semibold transition hover:border-stone-300 hover:shadow-md">Sale day</Link>
          </div>
          <div className="space-y-2 pt-2">
            {["Who bought the most bulls last year?", "Who hasn't been back since 2024?", "What did Matt Diehl buy?", "Who still owes money?", "How did each sire's sons sell in 2026?"].map((s) => (
              <button key={s} className="block w-full rounded-2xl border border-stone-200/80 bg-white px-4 py-3.5 text-left text-[17px] text-stone-700 transition hover:border-stone-300 hover:bg-stone-50" onClick={() => ask(s)}>{s}</button>
            ))}
          </div>
        </div>
      )}
      <div className={`space-y-4 py-4 ${msgs.length ? "flex-1" : ""}`}>
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            <div className={`inline-block max-w-full rounded-2xl px-4 py-3 text-lg ${m.role === "user" ? "bg-stone-900 text-white" : "border border-stone-200 bg-white"}`}>{m.content}</div>
            {m.blocks?.map((b, j) => <div key={j} className="mt-3 text-left">{b.type === "table" ? <AskTable b={b} /> : <AskChart b={b} />}</div>)}
            {m.cards && m.cards.length > 0 && <div className="mt-3 text-left"><AskCards cards={m.cards} /></div>}
          </div>
        ))}
        {busy && <div className="flex items-center gap-3 text-lg text-stone-500"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand-600" />{slow ? "Still working on it. Bigger questions can take up to a minute…" : "Looking that up…"}</div>}
        <div ref={bottom} />
      </div>
      {msgs.length === 0 ? (
        <div className="space-y-3 pb-4 pt-2">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input className="input py-4 text-lg" placeholder="Or type a question" value={text} onChange={(e) => setText(e.target.value)} />
          </form>
          <button onClick={mic} disabled={busy}
            className={`flex h-20 w-full items-center justify-center gap-3 rounded-2xl text-xl font-semibold text-white shadow-lg transition ${listening ? "animate-pulse bg-red-600 shadow-red-600/30" : "bg-brand-600 shadow-brand-600/25 hover:bg-brand-700"}`}>
            <Mic className="h-7 w-7" />{listening ? "Listening… tap to stop" : "Tap and ask"}
          </button>
          <label className="flex items-center justify-center gap-2 text-stone-600"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} /> Read answers out loud</label>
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
