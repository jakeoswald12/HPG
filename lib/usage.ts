"use client";
// Shared bits for app usage telemetry (see components/UsageTracker.tsx and the Admin → App usage panel).
import { supabase } from "@/lib/supabase/client";

/** Collapse record-specific URLs so "/people/abc-123" and "/people/def-456" count as one page. */
export function normalizePath(p: string) {
  return (p.split("?")[0] || "/")
    .replace(/^\/people\/[^/]+/, "/people/[id]")
    .replace(/^\/animals\/[^/]+/, "/animals/[id]")
    .replace(/^\/sale\/\d{4}/, "/sale/[year]")
    .replace(/^\/sale\/\[year\]\/invoices\/[^/]+/, "/sale/[year]/invoices/[number]")
    .replace(/\/$/, "") || "/";
}

const LABELS: [RegExp, string][] = [
  [/^\/$/, "Voice"],
  [/^\/people\/\[id\]/, "Person record"],
  [/^\/people/, "People"],
  [/^\/prospects/, "Prospects"],
  [/^\/animals\/\[id\]/, "Bull / animal record"],
  [/^\/herd\/import/, "Herd import"],
  [/^\/herd/, "Herd"],
  [/^\/pasture/, "Farms"],
  [/^\/sale\/\[year\]\/checkin/, "Sale Day · Check-in"],
  [/^\/sale\/\[year\]\/clerk/, "Sale Day · Clerk"],
  [/^\/sale\/\[year\]\/invoices/, "Sale Day · Invoices"],
  [/^\/sale-order/, "Sale Order"],
  [/^\/sale/, "Sale Day"],
  [/^\/private-treaty/, "Private Treaty"],
  [/^\/history/, "Sales History"],
  [/^\/descriptions/, "Descriptions"],
  [/^\/catalogs/, "Sale Books"],
  [/^\/analytics/, "Genetics"],
  [/^\/genetics/, "Genetics"],
  [/^\/sire-finder/, "Sire Finder"],
  [/^\/reports/, "Reports"],
  [/^\/credits/, "Credits"],
  [/^\/insights/, "Insights"],
  [/^\/web-activity/, "Analytics"],
  [/^\/visitors/, "Website visitors"],
  [/^\/brian/, "Brian page"],
  [/^\/admin/, "Admin"],
];
export function pageLabel(path: string) {
  return LABELS.find(([re]) => re.test(path))?.[1] ?? path;
}

export const APP_LABEL: Record<string, string> = {
  phone_app: "Phone app (home screen)",
  phone_browser: "Phone browser",
  tablet_app: "Tablet app (home screen)",
  tablet: "Tablet browser",
  computer: "Computer",
};

/** Log a one-off action (e.g. an Ask question). Never throws. */
export function trackEvent(kind: string, extra: { mode?: string; ok?: boolean; seconds?: number } = {}) {
  try {
    let session: string | null = null;
    try { session = JSON.parse(localStorage.getItem("hpg-usage-session") ?? "null")?.id ?? null; } catch { /* ignore */ }
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const mobile = /iPhone|iPad|iPod|Android|Mobile/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const app = standalone ? "phone_app" : mobile ? "phone_browser" : "computer";
    supabase().rpc("track_event", { p_session: session, p_kind: kind, p_mode: extra.mode ?? null, p_ok: extra.ok ?? null, p_seconds: extra.seconds ?? null, p_app: app }).then(() => {}, () => {});
  } catch { /* telemetry must never break the app */ }
}
