"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { Search } from "lucide-react";

export type PersonHit = {
  id: string; first_name: string; last_name: string; notes: string | null;
  addresses: { line1: string | null; city: string | null; state: string | null; zip: string | null; is_primary: boolean }[];
  contact_points: { kind: string; value: string; label: string | null; is_primary: boolean }[];
  person_ranch: { ranches: { id: string; name: string } | null }[];
};

const SELECT = "id,first_name,last_name,notes,addresses(line1,city,state,zip,is_primary),contact_points(kind,value,label,is_primary),person_ranch(ranches(id,name))";

export async function searchPeople(q: string): Promise<PersonHit[]> {
  const sb = supabase();
  const t = q.trim();
  if (t.length < 2) return [];
  const digits = t.replace(/\D/g, "");
  if (digits.length >= 4) {
    const { data: cps } = await sb.from("contact_points").select("person_id").ilike("value", `%${digits.slice(-4)}%`).not("person_id", "is", null).limit(30);
    const ids = [...new Set((cps ?? []).map((c: { person_id: string }) => c.person_id))];
    if (!ids.length) return [];
    const { data } = await sb.from("people").select(SELECT).in("id", ids).is("merged_into", null).limit(30);
    return (data ?? []) as PersonHit[];
  }
  const parts = t.split(/\s+/);
  let query = sb.from("people").select(SELECT).is("merged_into", null).limit(30);
  if (parts.length === 1) {
    query = query.or(`last_name.ilike.${parts[0]}%,first_name.ilike.${parts[0]}%`);
  } else {
    query = query.ilike("first_name", `${parts[0]}%`).ilike("last_name", `${parts.slice(1).join(" ")}%`);
  }
  const { data } = await query.order("last_name").order("first_name");
  const rows = (data ?? []) as PersonHit[];
  if (parts.length === 1) {
    const { data: r } = await sb.from("ranches").select("id,name,person_ranch(people(" + SELECT + "))").ilike("name", `%${t}%`).limit(10);
    for (const ranch of r ?? []) for (const pr of (ranch as { person_ranch: { people: PersonHit }[] }).person_ranch ?? []) if (pr.people && !rows.find((x) => x.id === pr.people.id)) rows.push(pr.people);
  }
  return rows;
}

export function addrLine(p: PersonHit) {
  const a = p.addresses.find((a) => a.is_primary) ?? p.addresses[0];
  return a ? [a.line1, [a.city, a.state].filter(Boolean).join(", "), a.zip].filter(Boolean).join(" · ") : "";
}
export function phone(p: PersonHit) {
  const c = p.contact_points.find((c) => c.kind === "phone" && c.is_primary) ?? p.contact_points.find((c) => c.kind === "phone");
  return c?.value ?? "";
}
export function ranchName(p: PersonHit) {
  return p.person_ranch.map((r) => r.ranches?.name).filter(Boolean).join(", ");
}

export default function PersonPicker({ onPick, autoFocus, placeholder }: { onPick: (p: PersonHit) => void; autoFocus?: boolean; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PersonHit[]>([]);
  useEffect(() => {
    const t = setTimeout(() => searchPeople(q).then(setHits), 200);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
        <input className="input min-h-13 pl-12 text-lg" autoFocus={autoFocus} placeholder={placeholder ?? "Search by name, ranch, or last 4 of phone"} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {hits.length > 0 && (
        <ul className="max-h-[55vh] divide-y divide-stone-100 overflow-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
          {hits.map((p) => (
            <li key={p.id}>
              <button className="w-full px-4 py-3 text-left transition hover:bg-stone-50" onClick={() => { onPick(p); setQ(""); setHits([]); }}>
                <div className="font-semibold">{p.first_name} {p.last_name} {ranchName(p) && <span className="font-normal text-stone-500">· {ranchName(p)}</span>}</div>
                <div className="text-sm text-stone-500">{addrLine(p)} {phone(p) && `· ${phone(p)}`}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
