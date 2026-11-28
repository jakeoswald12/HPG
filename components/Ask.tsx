"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";

type Card = { kind: string; href: string; title: string; subtitle?: string };
type Msg = { role: "user" | "assistant"; content: string; cards?: Card[] };

type SR = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export default function Ask({ name }: { name?: string | null }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [speak, setSpeak] = useState(true);
  const rec = useRef<SR | null>(null);
  const heard = useRef("");
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { if (msgs.length) bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  async function ask(q: string) {
    if (!q.trim()) return;
    const next: Msg[] = [...msgs, { role: "user", content: q.trim() }];
    setMsgs(next); setText(""); setBusy(true);
    try {
      const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }) });
      const j = await r.json();
      setMsgs([...next, { role: "assistant", content: j.text ?? j.error ?? "No answer", cards: j.cards }]);
      if (speak && j.text && "speechSynthesis" in window) { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(j.text)); }
    } finally { setBusy(false); }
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
    <div className="mx-auto flex min-h-[calc(100dvh-144px)] max-w-xl flex-col p-4 md:min-h-[calc(100dvh-64px)]">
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
            {m.cards && m.cards.length > 0 && (
              <div className="mt-2 space-y-2">
                {m.cards.map((c) => (
                  <Link key={c.href} href={c.href} className="block rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-brand-600/40 hover:shadow-md">
                    <div className="text-xl font-bold">{c.title}</div>{c.subtitle && <div className="text-stone-500">{c.subtitle}</div>}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="text-lg text-stone-500">Looking that up…</div>}
        <div ref={bottom} />
      </div>
      <div className={`space-y-3 bg-[var(--bg)] pb-4 pt-2 ${msgs.length ? "sticky bottom-[calc(64px+env(safe-area-inset-bottom))] md:bottom-0" : ""}`}>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <input className="input py-4 text-lg" placeholder="Or type a question" value={text} onChange={(e) => setText(e.target.value)} />
        </form>
        <button onClick={mic} disabled={busy}
          className={`flex h-20 w-full items-center justify-center gap-3 rounded-2xl text-xl font-semibold text-white shadow-lg transition ${listening ? "animate-pulse bg-red-600 shadow-red-600/30" : "bg-brand-600 shadow-brand-600/25 hover:bg-brand-700"}`}>
          <Mic className="h-7 w-7" />{listening ? "Listening… tap to stop" : "Tap and ask"}
        </button>
        <label className="flex items-center justify-center gap-2 text-stone-600"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} /> Read answers out loud</label>
      </div>
    </div>
  );
}
