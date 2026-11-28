"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Mode = "code" | "verify" | "password" | "reset" | "new";

export default function Login() {
  const [mode, setMode] = useState<Mode>("code");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = () => { window.location.href = new URLSearchParams(window.location.search).get("next") || "/"; };

  useEffect(() => {
    const sb = supabase();
    const p = new URLSearchParams(window.location.search);
    if (p.get("reset") === "1") setMode("new");
    // Tapping the link in the email (instead of typing the code) signs in here too.
    const { data } = sb.auth.onAuthStateChange((event: string, session: unknown) => {
      if (event === "PASSWORD_RECOVERY") setMode("new");
      else if (event === "SIGNED_IN" && session && p.get("reset") !== "1") done();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function send() {
    const { error } = await supabase().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + "/login" + window.location.search } });
    if (error) throw error;
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (err: unknown) {
      const m = err instanceof Error ? err.message : String(err);
      setMsg(/rate limit|security purposes/i.test(m) ? "Too many emails just now. Wait a minute and try again." : m);
    } finally { setBusy(false); }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabase();
    run(async () => {
      if (mode === "code") {
        await send(); setMode("verify"); setCode("");
      } else if (mode === "verify") {
        const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.replace(/\D/g, ""), type: "email" });
        if (error) throw new Error(/expired|invalid/i.test(error.message) ? "That code didn't work or has expired. Send a new one." : error.message);
        done();
      } else if (mode === "password") {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        done();
      } else if (mode === "new") {
        const { data: s } = await sb.auth.getSession();
        if (!s.session) throw new Error("This reset link has expired or was opened in a different browser. Sign in with an email code instead.");
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
        window.location.href = "/";
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/login?reset=1" });
        if (error) throw error;
        setMsg("If that email has an account, a reset link is on its way.");
      }
    });
  }

  const title = { code: "Sign in", verify: "Check your email", password: "Sign in with password", reset: "Reset password", new: "Choose a new password" }[mode];
  const button = { code: "Email me a sign-in code", verify: "Sign in", password: "Sign in", reset: "Send reset link", new: "Save new password" }[mode];

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <div className="flex flex-col items-center gap-2">
          <img src="/logo.png" alt="High Point Genetics" className="h-16 w-auto" />
          <h1 className="h1">{title}</h1>
        </div>

        {mode === "verify" ? (
          <>
            <p className="text-sm text-neutral-600">We sent a sign-in email to <b>{email}</b>. Type the code from it below, or just tap the link in the email.</p>
            <div>
              <label className="label">Code</label>
              <input className="input text-center text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" autoFocus required
                pattern="[0-9 ]{6,12}" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
          </>
        ) : mode !== "new" && (
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        )}

        {(mode === "password" || mode === "new") && (
          <div>
            <label className="label">{mode === "new" ? "New password (8+ characters)" : "Password"}</label>
            <input className="input" type="password" autoComplete={mode === "new" ? "new-password" : "current-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        )}

        <button className="btn w-full py-3 text-base" disabled={busy}>{busy ? "…" : button}</button>
        {msg && <p className="rounded-lg bg-neutral-100 p-3 text-sm">{msg}</p>}

        <div className="flex justify-between text-sm text-neutral-600">
          {mode === "code" && <><span /><button type="button" onClick={() => setMode("password")}>Use a password instead</button></>}
          {mode === "verify" && <><button type="button" onClick={() => { setMode("code"); setMsg(null); }}>Different email</button>
            <button type="button" disabled={busy} onClick={() => run(async () => { await send(); setMsg("New code sent."); })}>Send a new code</button></>}
          {mode === "password" && <><button type="button" onClick={() => setMode("code")}>Email me a code instead</button>
            <button type="button" onClick={() => setMode("reset")}>Forgot password?</button></>}
          {(mode === "reset" || mode === "new") && <button type="button" onClick={() => setMode("code")}>Back to sign in</button>}
        </div>
        {mode === "code" && <p className="text-center text-[11px] text-neutral-400">New here? Enter your email and we&apos;ll send a code. You&apos;ll see sale data once an admin has added your email.</p>}
      </form>
    </div>
  );
}
