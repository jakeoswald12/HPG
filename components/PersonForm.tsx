"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { PersonHit } from "@/components/PersonPicker";

export type PersonDraft = {
  id?: string; first_name: string; last_name: string; ranch: string; phone: string; email: string;
  line1: string; city: string; state: string; zip: string; notes: string;
  /** Only set by screens that edit statuses (the profile). Left undefined, statuses aren't touched on save. */
  statuses?: string[]; closed_reason?: string;
  /** Profile editing: an emptied phone/email/ranch removes it instead of keeping the old one. */
  clearEmpty?: boolean;
};
export const emptyDraft: PersonDraft = { first_name: "", last_name: "", ranch: "", phone: "", email: "", line1: "", city: "", state: "", zip: "", notes: "" };

export function draftFrom(p: PersonHit & { statuses?: string[] | null; closed_reason?: string | null }): PersonDraft {
  const a = p.addresses.find((a) => a.is_primary) ?? p.addresses[0];
  const ph = p.contact_points.find((c) => c.kind === "phone" && c.is_primary) ?? p.contact_points.find((c) => c.kind === "phone");
  const em = p.contact_points.find((c) => c.kind === "email" && c.is_primary) ?? p.contact_points.find((c) => c.kind === "email");
  return {
    id: p.id, first_name: p.first_name, last_name: p.last_name, ranch: p.person_ranch[0]?.ranches?.name ?? "",
    phone: ph?.value ?? "", email: em?.value ?? "", line1: a?.line1 ?? "", city: a?.city ?? "", state: a?.state ?? "", zip: a?.zip ?? "",
    notes: p.notes ?? "",
    ...(p.statuses !== undefined ? { statuses: p.statuses ?? [], closed_reason: p.closed_reason ?? "" } : {}),
  };
}

function normPhone(v: string) {
  const d = v.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : v.trim();
}

/** Create or update a person with one primary phone, email, address and ranch. Returns person id. */
export async function savePerson(d: PersonDraft): Promise<{ id: string; ranch_id: string | null }> {
  const sb = supabase();
  let id = d.id;
  const base: Record<string, unknown> = { first_name: d.first_name.trim(), last_name: d.last_name.trim(), notes: d.notes.trim() || null };
  if (d.statuses) { base.statuses = d.statuses; base.closed_reason = d.statuses.includes("closed") ? (d.closed_reason ?? "").trim() || null : null; }
  if (id) {
    const { error } = await sb.from("people").update(base).eq("id", id);
    if (error) throw error;
  } else {
    const { data, error } = await sb.from("people").insert({ ...base, source: "sale-day check-in" }).select("id").single();
    if (error) throw error;
    id = data.id as string;
  }
  // contact points
  for (const [kind, raw] of [["phone", normPhone(d.phone)], ["email", d.email.trim().toLowerCase()]] as const) {
    if (!raw) {
      if (d.clearEmpty) await sb.from("contact_points").delete().eq("person_id", id).eq("kind", kind).eq("is_primary", true);
      continue;
    }
    const { data: existing } = await sb.from("contact_points").select("id,value,is_primary").eq("person_id", id).eq("kind", kind);
    const same = (existing ?? []).find((c: { value: string }) => c.value.toLowerCase() === raw.toLowerCase());
    if (same) {
      if (!same.is_primary) {
        await sb.from("contact_points").update({ is_primary: false }).eq("person_id", id).eq("kind", kind);
        await sb.from("contact_points").update({ is_primary: true }).eq("id", same.id);
      }
    } else {
      await sb.from("contact_points").update({ is_primary: false }).eq("person_id", id).eq("kind", kind);
      await sb.from("contact_points").insert({ person_id: id, kind, value: raw, is_primary: true });
    }
  }
  // address
  if (d.line1 || d.city) {
    const { data: addrs } = await sb.from("addresses").select("id,line1,city").eq("person_id", id);
    const same = (addrs ?? []).find((a: { line1: string | null; city: string | null }) =>
      (a.line1 ?? "").toLowerCase() === d.line1.trim().toLowerCase() && (a.city ?? "").toLowerCase() === d.city.trim().toLowerCase());
    const row = { line1: d.line1.trim() || null, city: d.city.trim() || null, state: d.state.trim().toUpperCase() || null, zip: d.zip.trim() || null };
    await sb.from("addresses").update({ is_primary: false }).eq("person_id", id);
    if (same) await sb.from("addresses").update({ ...row, is_primary: true }).eq("id", same.id);
    else await sb.from("addresses").insert({ ...row, person_id: id, is_primary: true });
  }
  // ranch
  let ranch_id: string | null = null;
  if (d.clearEmpty) {
    // Profile editing: the ranch field replaces their ranch link (the ranch record itself is kept for anyone else on it)
    const { data: links } = await sb.from("person_ranch").select("ranch_id,ranches(name)").eq("person_id", id);
    const keep = d.ranch.trim().toLowerCase();
    for (const l of (links ?? []) as unknown as { ranch_id: string; ranches: { name: string } | null }[])
      if ((l.ranches?.name ?? "").toLowerCase() !== keep) await sb.from("person_ranch").delete().eq("person_id", id).eq("ranch_id", l.ranch_id);
  }
  if (d.ranch.trim()) {
    const { data: r } = await sb.from("ranches").select("id").ilike("name", d.ranch.trim()).maybeSingle();
    ranch_id = r?.id ?? null;
    if (!ranch_id) {
      const { data: nr } = await sb.from("ranches").insert({ name: d.ranch.trim() }).select("id").single();
      ranch_id = nr?.id ?? null;
    }
    if (ranch_id) await sb.from("person_ranch").upsert({ person_id: id, ranch_id }, { onConflict: "person_id,ranch_id" });
  }
  return { id: id!, ranch_id };
}

export default function PersonForm({ draft, onChange }: { draft: PersonDraft; onChange: (d: PersonDraft) => void }) {
  const [d, setD] = useState(draft);
  useEffect(() => setD(draft), [draft]);
  type TextKey = "first_name" | "last_name" | "ranch" | "phone" | "email" | "line1" | "city" | "state" | "zip" | "notes";
  const f = (k: TextKey) => ({
    value: d[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { const n = { ...d, [k]: e.target.value }; setD(n); onChange(n); },
  });
  return (
    <div className="grid grid-cols-6 gap-3">
      <div className="col-span-3"><label className="label">First name(s)</label><input className="input" {...f("first_name")} /></div>
      <div className="col-span-3"><label className="label">Last name</label><input className="input" {...f("last_name")} /></div>
      <div className="col-span-6"><label className="label">Ranch / company (optional)</label><input className="input" {...f("ranch")} /></div>
      <div className="col-span-3"><label className="label">Cell phone</label><input className="input" inputMode="tel" {...f("phone")} /></div>
      <div className="col-span-3"><label className="label">Email</label><input className="input" type="email" {...f("email")} /></div>
      <div className="col-span-6"><label className="label">Address</label><input className="input" {...f("line1")} /></div>
      <div className="col-span-3"><label className="label">City</label><input className="input" {...f("city")} /></div>
      <div className="col-span-1"><label className="label">State</label><input className="input" maxLength={2} {...f("state")} /></div>
      <div className="col-span-2"><label className="label">Zip</label><input className="input" {...f("zip")} /></div>
      <div className="col-span-6"><label className="label">Notes</label><textarea className="input" rows={2} {...f("notes")} /></div>
    </div>
  );
}
