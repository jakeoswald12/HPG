"use client";
// Quiet usage telemetry for the staff app: how often it's opened, how many minutes are actually spent in it,
// phone app vs browser vs computer, and which pages. Only Jake can read the results (Admin → App usage).
//
// - An "open" is a session: a fresh load, or coming back after 30+ minutes away.
// - Minutes only count while the screen is visible AND someone has touched/typed/scrolled in the last 2 minutes,
//   so a tab left open all day doesn't inflate the numbers.
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { normalizePath } from "@/lib/usage";

const TICK = 5;             // seconds between activity checks
const IDLE = 120_000;       // no input for 2 minutes = not counted
const GAP = 30 * 60_000;    // away 30+ minutes = a new open
const FLUSH = 30_000;       // send counts every 30s
const KEY = "hpg-usage-session";

function appKind() {
  const ua = navigator.userAgent;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const phone = /iPhone|iPod|Android.*Mobile|Mobile/.test(ua) && !ipad;
  const tablet = ipad || (/Android/.test(ua) && !/Mobile/.test(ua));
  const os = /iPhone|iPad|iPod/.test(ua) || ipad ? "iOS" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Other";
  const app = standalone ? (tablet ? "tablet_app" : "phone_app") : phone ? "phone_browser" : tablet ? "tablet" : "computer";
  return { app, os };
}

function newId() {
  return crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
}

export default function UsageTracker() {
  const path = usePathname();
  const st = useRef({ session: "", lastInput: Date.now(), lastActive: 0, path: "", pending: new Map<string, { s: number; v: number }>(), token: "" });

  // Session + activity loop (once).
  useEffect(() => {
    const s = st.current;
    const { app, os } = appKind();
    const bump = (p: string, sec: number, view: number) => {
      const cur = s.pending.get(p) ?? { s: 0, v: 0 };
      cur.s += sec; cur.v += view; s.pending.set(p, cur);
    };
    const ensureSession = () => {
      let saved: { id: string; at: number } | null = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* ignore */ }
      const recent = saved && Date.now() - saved.at < GAP;
      if (!s.session) s.session = recent ? saved!.id : newId();
      else if (!recent && s.lastActive && Date.now() - s.lastActive >= GAP) { flush(true); s.session = newId(); }
      else return false;
      try { localStorage.setItem(KEY, JSON.stringify({ id: s.session, at: Date.now() })); } catch { /* ignore */ }
      return !recent;
    };
    const send = (session: string, p: string, sec: number, view: boolean, beacon: boolean) => {
      const body = { p_session: session, p_app: app, p_os: os, p_path: p, p_seconds: sec, p_view: view };
      if (beacon && s.token) {
        // keepalive so the last few seconds still land when the app is closed or backgrounded
        fetch(`${SUPABASE_URL}/rest/v1/rpc/track_usage`, {
          method: "POST", keepalive: true,
          headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${s.token}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }).catch(() => {});
      } else {
        supabase().rpc("track_usage", body).then(() => {}, () => {});
      }
    };
    function flush(beacon = false) {
      if (!s.session || !s.pending.size) return;
      const session = s.session;
      for (const [p, c] of s.pending) if (c.s || c.v) send(session, p, c.s, c.v > 0, beacon);
      s.pending.clear();
    }
    const refreshToken = () => supabase().auth.getSession().then(({ data }: { data: { session: { access_token: string } | null } }) => { s.token = data.session?.access_token ?? ""; });
    refreshToken();
    const tokenTimer = setInterval(refreshToken, 5 * 60_000);

    const touch = () => {
      const wasIdle = Date.now() - s.lastInput > IDLE;
      s.lastInput = Date.now();
      if (wasIdle || !s.session) { if (ensureSession() && s.path) bump(s.path, 0, 1); }
    };
    let lastMove = 0;
    const move = () => { if (Date.now() - lastMove > 5000) { lastMove = Date.now(); touch(); } };
    const evs = ["pointerdown", "keydown", "touchstart", "wheel", "scroll"] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    window.addEventListener("mousemove", move, { passive: true });

    const tick = setInterval(() => {
      if (document.visibilityState !== "visible" || Date.now() - s.lastInput > IDLE || !s.path) return;
      if (ensureSession()) bump(s.path, 0, 1);
      bump(s.path, TICK, 0);
      s.lastActive = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify({ id: s.session, at: Date.now() })); } catch { /* ignore */ }
    }, TICK * 1000);
    const flusher = setInterval(() => flush(), FLUSH);

    const vis = () => {
      if (document.visibilityState === "hidden") flush(true);
      else { s.lastInput = Date.now(); if (ensureSession() && s.path) bump(s.path, 0, 1); }
    };
    const hide = () => flush(true);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", hide);
    return () => {
      flush(true);
      clearInterval(tick); clearInterval(flusher); clearInterval(tokenTimer);
      evs.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      window.removeEventListener("mousemove", move);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("pagehide", hide);
    };
  }, []);

  // Page changes = a page view.
  useEffect(() => {
    const s = st.current;
    if (!path || path.startsWith("/login") || path.startsWith("/display") || path.includes("/print")) { s.path = ""; return; }
    const p = normalizePath(path);
    if (p === s.path) return;
    s.path = p;
    s.lastInput = Date.now();
    if (!s.session) {
      let saved: { id: string; at: number } | null = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* ignore */ }
      s.session = saved && Date.now() - saved.at < GAP ? saved.id : newId();
      try { localStorage.setItem(KEY, JSON.stringify({ id: s.session, at: Date.now() })); } catch { /* ignore */ }
    }
    const cur = s.pending.get(p) ?? { s: 0, v: 0 };
    cur.v += 1; s.pending.set(p, cur);
  }, [path]);

  return null;
}
