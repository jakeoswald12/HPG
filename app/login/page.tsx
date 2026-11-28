"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase/client";

export default function Login() {
  const [mode, setMode] = useState<"in" | "up" | "reset">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabase();
    try {
      if (mode === "in") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const next = new URLSearchParams(window.location.search).get("next") || "/";
        window.location.href = next;
      } else if (mode === "up") {
        const { error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/login" } });
        if (error) throw error;
        setMsg("Check your email for a confirmation link, then come back and sign in. You'll only see data once an admin has added your email.");
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/login?reset=1" });
        if (error) throw error;
        setMsg("If that email has an account, a reset link is on its way.");
      }
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <div className="flex flex-col items-center gap-2">
          <img src="/logo.png" alt="High Point Genetics" className="h-16 w-auto" />
          <h1 className="h1">{mode === "in" ? "Sign in" : mode === "up" ? "Create account" : "Reset password"}</h1>
        </div>
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode !== "reset" && (
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        )}
        <button className="btn w-full py-3 text-base" disabled={busy}>{busy ? "…" : mode === "in" ? "Sign in" : mode === "up" ? "Create account" : "Send reset link"}</button>
        {msg && <p className="rounded-lg bg-neutral-100 p-3 text-sm">{msg}</p>}
        <div className="flex justify-between text-sm text-neutral-600">
          {mode !== "in" ? <button type="button" onClick={() => setMode("in")}>Back to sign in</button>
            : <button type="button" onClick={() => setMode("up")}>Create an account</button>}
          {mode === "in" && <button type="button" onClick={() => setMode("reset")}>Forgot password?</button>}
        </div>
      </form>
    </div>
  );
}
