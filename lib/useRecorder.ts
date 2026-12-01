"use client";
import { useEffect, useRef, useState } from "react";
import { speechMeter } from "@/lib/speech";

/* Voice dictation, same as the Ask screen: record on the device, transcribe on our server with the
   AI transcription model (proper punctuation, cattle vocabulary). Works in iPhone home-screen apps too. */

export type RecState = "idle" | "recording" | "transcribing";

export function useRecorder(kind: "note" | "question" = "note") {
  const [state, setState] = useState<RecState>("idle");
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef<((text: string) => void) | null>(null);
  const meter = useRef<ReturnType<typeof speechMeter> | null>(null);

  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); if (autoStop.current) clearTimeout(autoStop.current); }, []);

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setError("Voice isn't available on this device. Type it instead."); return false; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(s, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      recorder.current = r;
      r.start(250);
      meter.current = speechMeter(s);
      setState("recording");
      autoStop.current = setTimeout(() => { stop(); }, 5 * 60_000); // 5 minutes max
      return true;
    } catch {
      setError("I need permission to use the microphone. Allow it in this browser's settings, or type it instead.");
      return false;
    }
  }

  /** Stop recording and resolve with the transcribed text ("" if nothing was heard). */
  function stop(): Promise<string> {
    if (autoStop.current) clearTimeout(autoStop.current);
    const r = recorder.current;
    if (!r) { setState("idle"); return Promise.resolve(""); }
    setState("transcribing");
    return new Promise((resolve) => {
      done.current = resolve;
      r.onstop = async () => {
        stream.current?.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        recorder.current = null;
        const spoke = meter.current?.heard() ?? true; meter.current?.stop(); meter.current = null;
        // Nothing was said: act as if the button was never pressed.
        if (!spoke) { setState("idle"); done.current?.(""); done.current = null; return; }
        let text = "";
        try {
          const res = await fetch(`/api/transcribe?for=${kind}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob, signal: AbortSignal.timeout(90_000) });
          const j = await res.json().catch(() => ({}));
          text = (j.text ?? "").trim();
          if (!text && j.error) setError(j.error);
        } catch { setError("I couldn't hear that clearly. Try again, or type it."); }
        setState("idle");
        done.current?.(text); done.current = null;
      };
      try { r.stop(); } catch { setState("idle"); resolve(""); }
    });
  }

  /** Stop without transcribing. */
  function cancel() {
    if (autoStop.current) clearTimeout(autoStop.current);
    const r = recorder.current;
    if (r) { r.onstop = () => stream.current?.getTracks().forEach((t) => t.stop()); try { r.stop(); } catch { /* ignore */ } }
    meter.current?.stop(); meter.current = null;
    recorder.current = null; setState("idle");
  }

  return { state, error, setError, start, stop, cancel };
}
