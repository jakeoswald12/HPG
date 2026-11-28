"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export type SaleEvent = {
  id: string; year: number; name: string; kind: string; sale_date: string | null;
  location: string | null; settings: import("@/lib/pricing").EventSettings;
};

export function useSaleEvent(year: number) {
  const [ev, setEv] = useState<SaleEvent | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase().from("sale_events").select("*").eq("year", year).eq("kind", "auction").maybeSingle()
      .then(({ data }: { data: SaleEvent | null }) => { setEv(data); setLoading(false); });
  }, [year]);
  return { ev, loading };
}

export function useMe() {
  const [me, setMe] = useState<{ email: string; staff: boolean; role?: string; name?: string | null; hideAdmin?: boolean } | null>(null);
  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data } = await sb.auth.getUser();
      const email = data.user?.email ?? "";
      const { data: s } = await sb.from("staff").select("role,name,hide_admin").eq("email", email).maybeSingle();
      setMe({ email, staff: !!s, role: s?.role, name: s?.name ?? null, hideAdmin: !!s?.hide_admin });
    })();
  }, []);
  return me;
}

/** Re-runs `load` whenever any of the listed tables change (live updates across laptops). */
export function useLive(tables: string[], load: () => void, key: string) {
  const stable = useCallback(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    stable();
    const sb = supabase();
    const ch = sb.channel("live-" + key + "-" + Math.random().toString(36).slice(2));
    tables.forEach((t) => ch.on("postgres_changes", { event: "*", schema: "public", table: t }, () => stable()));
    ch.subscribe();
    return () => { sb.removeChannel(ch); };
  }, [stable, key]); // eslint-disable-line react-hooks/exhaustive-deps
}
