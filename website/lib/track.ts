"use client";
// First-party visitor tracking. One anonymous id per device (localStorage + cookie), one session per 30 idle minutes.
// Events queue in memory and go to /api/t in small batches (sendBeacon on hide), so tracking never slows the page.

type Ev = { k: string; path?: string; title?: string; lot?: string; sec?: number; meta?: unknown; at?: string; ref?: string };

const VID = "hp_vid";
const SID = "hp_sid";
const rid = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 22);

export function visitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    let v = localStorage.getItem(VID) || document.cookie.match(/(?:^|; )hp_vid=([^;]+)/)?.[1] || "";
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(v)) v = rid();
    localStorage.setItem(VID, v);
    document.cookie = `hp_vid=${v}; Max-Age=${60 * 60 * 24 * 400}; Path=/; SameSite=Lax`;
    return v;
  } catch { return rid(); }
}

function sessionId(): string {
  try {
    const raw = sessionStorage.getItem(SID) || localStorage.getItem(SID);
    const [id, last] = (raw ?? "").split(".");
    const s = id && Date.now() - Number(last) < 30 * 60 * 1000 ? id : rid().slice(0, 16);
    const val = `${s}.${Date.now()}`;
    sessionStorage.setItem(SID, val); localStorage.setItem(SID, val);
    return s;
  } catch { return "nosession"; }
}

let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let ctxSent = false;

function context() {
  const u = new URL(location.href);
  const p = (k: string) => u.searchParams.get(k) || undefined;
  return {
    screen: `${screen.width}x${screen.height}`,
    lang: navigator.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    ref: document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : undefined,
    landing: location.pathname + location.search,
    utm_source: p("utm_source"), utm_medium: p("utm_medium"), utm_campaign: p("utm_campaign"),
    hp: p("hp"), // personal code printed on mailers / texts
  };
}

export function flush(beacon = false) {
  if (!queue.length || typeof window === "undefined") return;
  const body = JSON.stringify({ v: visitorId(), s: sessionId(), ctx: ctxSent ? undefined : context(), events: queue });
  queue = []; ctxSent = true;
  if (timer) { clearTimeout(timer); timer = null; }
  if (beacon && navigator.sendBeacon) navigator.sendBeacon("/api/t", new Blob([body], { type: "text/plain" }));
  else fetch("/api/t", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
}

export function track(k: string, data: Omit<Ev, "k"> = {}) {
  if (typeof window === "undefined") return;
  queue.push({ k, path: location.pathname, at: new Date().toISOString(), ...data });
  if (queue.length >= 20) flush();
  else if (!timer) timer = setTimeout(() => flush(), 4000);
}

let installed = false;
let engagedMs = 0;
let lastTick = Date.now();
let activeUntil = 0;
let maxScroll = 0;

/** Called once from the root layout. */
export function installTracker() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  visitorId();

  const poke = () => { activeUntil = Date.now() + 30_000; };
  ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"].forEach((e) => addEventListener(e, poke, { passive: true }));
  poke();

  setInterval(() => {
    const now = Date.now();
    if (document.visibilityState === "visible" && now < activeUntil) engagedMs += now - lastTick;
    lastTick = now;
    const h = document.documentElement.scrollHeight - innerHeight;
    if (h > 0) maxScroll = Math.max(maxScroll, Math.round((scrollY / h) * 100));
  }, 1000);

  const report = () => {
    const sec = Math.round(engagedMs / 1000);
    if (sec >= 2) track("engage", { sec, meta: { scroll: maxScroll } });
    engagedMs = 0;
  };
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { report(); flush(true); } });
  addEventListener("pagehide", () => { report(); flush(true); });

  // Any element with data-track="name" (and optional data-track-meta / data-lot) is a tracked click.
  addEventListener("click", (e) => {
    const el = (e.target as HTMLElement)?.closest?.("[data-track],a[href^='tel:'],a[href^='mailto:'],a[target='_blank']") as HTMLElement | null;
    if (!el) return;
    const name = el.dataset.track || (el.getAttribute("href")?.startsWith("tel:") ? "call" : el.getAttribute("href")?.startsWith("mailto:") ? "email_click" : "outbound");
    let meta: unknown = el.dataset.trackMeta;
    try { meta = meta ? JSON.parse(String(meta)) : { href: el.getAttribute("href") ?? undefined, text: el.innerText?.slice(0, 60) }; } catch { /* keep string */ }
    track("click", { title: name, lot: el.dataset.lot, meta });
  }, { capture: true });
}

/** Page view on every client-side navigation. Reports engaged time for the page being left. */
export function pageView(path: string) {
  const sec = Math.round(engagedMs / 1000);
  if (sec >= 2) track("engage", { sec, meta: { scroll: maxScroll } });
  engagedMs = 0; maxScroll = 0;
  setTimeout(() => track("view", { path, title: document.title }), 50);
}
