"use client";
// Website (highpointbulls.com) data for staff: interest scores, favorites, Brian's suggestions and per-bull demand.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export const WEBSITE_URL = process.env.NEXT_PUBLIC_WEBSITE_URL || "https://highpointbulls.com";
export const WEB_CATALOG_YEAR = Number(process.env.NEXT_PUBLIC_WEB_CATALOG_YEAR || 2026);

export type Interest = "hot" | "warm" | "cold";
export const INTEREST: Record<Interest, { label: string; cls: string; hint: string }> = {
  hot: { label: "Hot", cls: "bg-red-50 text-red-700 ring-red-200", hint: "Active on the website in the last 2 weeks and engaged (catalog, favorites, lots of looking)" },
  warm: { label: "Warm", cls: "bg-amber-50 text-amber-800 ring-amber-200", hint: "Some website activity in the last 2 months" },
  cold: { label: "Cold", cls: "bg-sky-50 text-sky-700 ring-sky-200", hint: "Little or no recent website activity" },
};

export type WebPerson = {
  person_id: string; visits: number; page_views: number; engaged_seconds: number; first_seen: string; last_seen: string; visitor_ids: string[];
  favorites: number; mailed: number; digital: number; last_request: string | null; bulls_viewed: number; bull_seconds: number; points: number; days_since: number; interest: Interest;
};

export type LotInterest = { catalog_lot_id: string; sale_year: number; lot_number: string; animal_id: string | null; favorites: number; brian_picks: number; viewers: number; seconds: number };

let lotCache: Map<string, LotInterest> | null = null;
/** Favorites / viewers per animal for the Herd and Sale Order tables. */
export function useLotInterest() {
  const [m, setM] = useState<Map<string, LotInterest> | null>(lotCache);
  useEffect(() => {
    supabase().from("lot_interest").select("*").or("favorites.gt.0,viewers.gt.0,brian_picks.gt.0").then(({ data }: { data: unknown }) => {
      const map = new Map<string, LotInterest>();
      (data as LotInterest[] | null)?.forEach((r) => {
        if (!r.animal_id) return;
        const cur = map.get(r.animal_id);
        if (!cur || r.sale_year > cur.sale_year) map.set(r.animal_id, r);
      });
      lotCache = map; setM(map);
    });
  }, []);
  return m;
}

export function InterestChip({ level, className = "" }: { level: Interest | null | undefined; className?: string }) {
  if (!level) return null;
  const i = INTEREST[level];
  return <span title={i.hint} className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${i.cls} ${className}`}>{i.label}</span>;
}

/** Friendly one-liners for the activity timeline. */
export function eventLabel(e: { kind: string; title: string | null; path: string | null; meta?: Record<string, unknown> | null }, lot?: string | null) {
  const page = (e.title ?? "").replace(/\s*·\s*High Point Genetics.*$/i, "") || e.path || "a page";
  switch (e.kind) {
    case "view": return `Viewed ${page}`;
    case "bull_dwell": return `Looked at ${lot ? `Lot ${lot}` : "a bull"}`;
    case "fav": return `Saved ${lot ? `Lot ${lot}` : "a bull"} to favorites`;
    case "unfav": return `Removed ${lot ? `Lot ${lot}` : "a bull"} from favorites`;
    case "catalog": return e.title ?? "Requested a catalog";
    case "prefs": return "Set bull priorities";
    case "share_list": return `Shared their list${e.meta?.channel ? ` by ${e.meta.channel}` : ""}`;
    case "open_shared_list": return "Opened a shared list";
    case "contact": return "Sent a message";
    case "video_play": return `Watched ${lot ? `Lot ${lot}'s` : "a"} video`;
    case "print_list": return "Printed their list";
    case "search": return `Searched "${(e.meta?.q as string) ?? ""}"`;
    case "click": return e.title === "dvauction_register" ? "Clicked Register to bid (DVAuction)" : e.title === "call" ? "Tapped to call" : `Clicked ${e.title?.replace(/_/g, " ") ?? ""}`;
    case "engage": return null;
    default: return e.kind.replace(/_/g, " ");
  }
}

export const mins = (s: number) => (s < 60 ? `${Math.round(s)}s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} hr`);
export const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24); if (d < 30) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};
