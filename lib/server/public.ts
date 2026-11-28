import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";

// The public website (highpointbulls.com) talks to these routes with no sign-in.
export const anonDb = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// Sale books on Pasture to Publish, by sale year.
export const SALE_BOOKS: Record<number, string> = {
  2026: "highpointgenetics02282026api",
  2025: "highpointgenetics02222025api",
  2024: "highpointgenetics02242024api",
  2023: "highpointgenetics02252023api",
  2022: "highpointgenetics02262022api",
};
export const saleBookUrl = (year: number) =>
  SALE_BOOKS[year] ? `https://www.pasturetopublish.com/salebooks/ranch-637454504044176507/${SALE_BOOKS[year]}/flip-book/#1` : null;

export function device(ua: string) {
  if (/iPad|Tablet/i.test(ua)) return "Tablet";
  if (/iPhone|Android.+Mobile|Mobile/i.test(ua)) return "Phone";
  return "Computer";
}
export const geo = (h: Headers) => {
  const dec = (v: string | null) => { try { return v ? decodeURIComponent(v) : null; } catch { return v; } };
  return { city: dec(h.get("x-vercel-ip-city")), region: h.get("x-vercel-ip-country-region"), country: h.get("x-vercel-ip-country") };
};
