"use client";
import type { VoiceName } from "@/lib/voices";

/* Spoken answers in Jarvis's voice (ElevenLabs, through /api/speak).
   One <audio> element for the whole app: iPhones only let a page play sound after a tap, so the first tap on
   Tap and Talk "unlocks" it and every answer after that can play on its own, through the phone or whatever
   Bluetooth speaker it's connected to. If the real voice can't be reached, the phone's built-in voice fills in. */

export type VoicePref = VoiceName | "off";
const KEY = "hpg_voice";
export function getVoicePref(): VoicePref {
  // Betty was retired; anyone who had picked her gets Jarvis (the same voice once called Doug).
  try { const v = localStorage.getItem(KEY); if (v === "off") return v; } catch { /* storage unavailable */ }
  return "doug";
}
export function setVoicePref(v: VoicePref) { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } }

let el: HTMLAudioElement | null = null;
let unlocked = false;
let current: { resolve: () => void } | null = null;
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

function audio() {
  if (!el) { el = new Audio(); el.preload = "auto"; (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true; }
  return el;
}

/** Call from a tap. Lets later answers play without another tap (iPhone rule). */
export function unlockAudio() {
  const a = audio();
  if (unlocked) return;
  try { a.src = SILENT; const p = a.play(); if (p) p.then(() => { unlocked = true; }).catch(() => {}); } catch { /* ignore */ }
  try { window.speechSynthesis?.speak(new SpeechSynthesisUtterance("")); } catch { /* ignore */ }
  beepCtx(); // wake the chime too
}

export function stopSpeaking() {
  const a = el;
  if (a) { a.pause(); a.removeAttribute("src"); a.load(); }
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  current?.resolve(); current = null;
}

/** Speak text and resolve when it's finished (or stopped). Never rejects. */
export function speak(text: string, voice: VoicePref): Promise<void> {
  stopSpeaking();
  if (voice === "off" || !text.trim()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => { if (done) return; done = true; cleanup(); if (current?.resolve === finish) current = null; resolve(); };
    current = { resolve: finish };
    const a = audio();
    let started = false;
    const fallback = () => { if (done || started) return; cleanup(); builtIn(text).then(finish); };
    const onPlaying = () => { started = true; };
    const cleanup = () => { a.removeEventListener("ended", finish); a.removeEventListener("error", fallback); a.removeEventListener("playing", onPlaying); clearTimeout(t); };
    // If nothing starts playing within 8 seconds, use the phone's voice instead.
    const t = setTimeout(fallback, 8000);
    a.addEventListener("ended", finish);
    a.addEventListener("error", fallback);
    a.addEventListener("playing", onPlaying);
    a.src = `/api/speak?v=${voice}&t=${encodeURIComponent(text.slice(0, 2400))}`;
    a.play().catch(fallback);
  });
}

function builtIn(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.onend = () => resolve(); u.onerror = () => resolve();
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
  });
}

/* ---------- little chimes so Brian knows when it's listening ---------- */
let ctx: AudioContext | null = null;
function beepCtx() {
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!ctx && C) ctx = new C();
    if (ctx?.state === "suspended") ctx.resume().catch(() => {});
  } catch { /* ignore */ }
  return ctx;
}
/** "up" = I'm listening, "down" = done listening. */
export function chime(kind: "up" | "down") {
  const c = beepCtx(); if (!c) return;
  const notes = kind === "up" ? [660, 880] : [660, 440];
  notes.forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.value = f;
    const t0 = c.currentTime + i * 0.13;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
    o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + 0.13);
  });
}

/* ---------- hands-free: notice when he stops talking ---------- */
/** Watches the mic. Calls onSpeech when he starts talking, onDone after ~1.4s of quiet once he has talked,
    onIdle if he never says anything. Returns a stop function. */
export function watchForSilence(stream: MediaStream, h: { onSpeech?: () => void; onDone: () => void; onIdle: () => void }, opts = { quietMs: 1400, idleMs: 12000 }) {
  const c = beepCtx();
  if (!c) return () => {};
  const src = c.createMediaStreamSource(stream);
  const an = c.createAnalyser(); an.fftSize = 1024;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const t0 = performance.now();
  let floor = 0.01, heard = false, lastLoud = 0, stopped = false, samples = 0;
  const tick = () => {
    if (stopped) return;
    an.getFloatTimeDomainData(buf);
    let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const now = performance.now();
    if (now - t0 < 400) { floor = Math.max(floor, rms); samples++; }      // first moment: learn the wind/cattle noise level
    else {
      const loud = rms > Math.max(0.03, floor * 2.5);
      if (loud) { if (!heard) h.onSpeech?.(); heard = true; lastLoud = now; }
      if (heard && now - lastLoud > opts.quietMs) { stop(); h.onDone(); return; }
      if (!heard && now - t0 > opts.idleMs) { stop(); h.onIdle(); return; }
      if (!loud && !heard) floor = floor * 0.98 + rms * 0.02;             // keep adjusting to steady background noise
    }
    setTimeout(tick, 80);
  };
  const stop = () => { stopped = true; try { src.disconnect(); } catch { /* ignore */ } };
  void samples;
  tick();
  return stop;
}

/** Listens alongside a recording and reports whether anyone actually spoke, so an accidental tap
    with nothing said can be thrown away instead of sent. If the phone can't measure it, assume he spoke. */
export function speechMeter(stream: MediaStream) {
  let heard = false, stopped = false;
  const c = beepCtx();
  if (!c) return { heard: () => true, stop: () => {} };
  let src: MediaStreamAudioSourceNode;
  try { src = c.createMediaStreamSource(stream); } catch { return { heard: () => true, stop: () => {} }; }
  const an = c.createAnalyser(); an.fftSize = 1024; src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const t0 = performance.now(); let floor = 0.01, loudFor = 0;
  const tick = () => {
    if (stopped) return;
    an.getFloatTimeDomainData(buf);
    let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    if (performance.now() - t0 < 300) floor = Math.max(floor, rms);
    else if (rms > Math.max(0.03, floor * 2.5)) { loudFor += 80; if (loudFor >= 240) heard = true; }
    else { loudFor = 0; floor = floor * 0.98 + rms * 0.02; }
    setTimeout(tick, 80);
  };
  tick();
  return { heard: () => heard, stop: () => { stopped = true; try { src.disconnect(); } catch { /* ignore */ } } };
}

/* Keep the phone's screen awake during a hands-free conversation (a locked phone stops listening). */
let lock: { release: () => Promise<void> } | null = null;
export async function keepAwake(on: boolean) {
  try {
    const n = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    if (on && !lock && n.wakeLock) lock = await n.wakeLock.request("screen");
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { /* not supported */ }
}
