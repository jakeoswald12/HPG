"use client";
import { useState } from "react";
import { Check, Loader2, Send } from "lucide-react";
import { track, visitorId } from "@/lib/track";

export default function ContactForm() {
  const [f, setF] = useState({ first: "", last: "", email: "", phone: "", message: "" });
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(""); track("form_submit", { title: "contact" });
    const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, v: visitorId() }) }).then((r) => r.json()).catch(() => ({ error: "Connection problem" }));
    setBusy(false); if (r.error) return setErr(r.error); setDone(true);
  }
  if (done) return <div className="card p-10 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage/15 text-sage"><Check size={28} /></div><p className="mt-4 font-display text-[28px]">Thanks, {f.first}.</p><p className="mt-2 text-soil">We&apos;ll be in touch soon.</p></div>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={submit} className="card grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
      <label><span className="field-label">First name</span><input required className="field" autoComplete="given-name" value={f.first} onChange={set("first")} /></label>
      <label><span className="field-label">Last name</span><input required className="field" autoComplete="family-name" value={f.last} onChange={set("last")} /></label>
      <label><span className="field-label">Email</span><input required type="email" className="field" autoComplete="email" value={f.email} onChange={set("email")} /></label>
      <label><span className="field-label">Phone <span className="font-normal text-dust">(optional)</span></span><input type="tel" className="field" autoComplete="tel" value={f.phone} onChange={set("phone")} /></label>
      <label className="sm:col-span-2"><span className="field-label">How can we help?</span><textarea required rows={5} className="field" value={f.message} onChange={set("message")} /></label>
      {err && <p className="text-[14px] font-semibold text-ember sm:col-span-2">{err}</p>}
      <button disabled={busy} className="btn sm:col-span-2">{busy ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />} Send message</button>
    </form>
  );
}
