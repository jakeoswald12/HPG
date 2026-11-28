"use client";
import { supabase } from "@/lib/supabase/client";

export type InvLine = { sale_id: string; lot_number: string; sale_order: number | null; price: number; share: number; description: string | null };

/** All auction purchases for one buyer number, in the order they sold. Split bulls are prorated by share. */
export async function purchasesFor(eventId: string, bidder: { id: string; person_id: string | null; ranch_id: string | null }) {
  const sb = supabase();
  const { data } = await sb.from("sales")
    .select("id,price,bidder_id,description,lots(lot_number,sale_order),sale_buyers(person_id,ranch_id,share_pct)")
    .eq("sale_event_id", eventId);
  const lines: InvLine[] = [];
  for (const s of (data ?? []) as unknown as { id: string; price: number; bidder_id: string; description: string | null; lots: { lot_number: string; sale_order: number | null } | null; sale_buyers: { person_id: string | null; ranch_id: string | null; share_pct: number }[] }[]) {
    const mine = s.sale_buyers.find((b) => (bidder.person_id && b.person_id === bidder.person_id) || (!b.person_id && bidder.ranch_id && b.ranch_id === bidder.ranch_id));
    if (!mine && s.bidder_id !== bidder.id) continue;
    const share = s.sale_buyers.length > 1 ? Number(mine?.share_pct ?? 100) : 100;
    lines.push({ sale_id: s.id, lot_number: s.lots?.lot_number ?? "", sale_order: s.lots?.sale_order ?? null, price: Math.round(Number(s.price) * share) / 100, share, description: s.description });
  }
  lines.sort((a, b) => (a.sale_order ?? 1e9) - (b.sale_order ?? 1e9));
  return lines;
}
