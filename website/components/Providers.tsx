"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { installTracker, pageView, track, visitorId } from "@/lib/track";

type FavState = {
  ids: string[];
  list: string | null;
  has: (id: string) => boolean;
  toggle: (id: string, source: string, lot?: string) => Promise<void>;
  setFromList: (list: string, ids: string[]) => void;
  ready: boolean;
  pulse: number; // bumps on every add, for the nav badge animation
  known: boolean | null; // has this device told us who they are? null = still checking
  firstName: string | null;
  setKnown: (first?: string | null) => void;
  picks: { lot: string; note: string | null }[]; // Brian's suggestions for this person
};

const Ctx = createContext<FavState | null>(null);
export const useFavorites = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("FavoritesProvider missing");
  return c;
};

const LS = "hp_favs";

export default function Providers({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [ids, setIds] = useState<string[]>([]);
  const [list, setList] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pulse, setPulse] = useState(0);
  const pending = useRef(0);
  const [known, setKnownState] = useState<boolean | null>(null);
  const [firstName, setFirst] = useState<string | null>(null);
  const [picks, setPicks] = useState<{ lot: string; note: string | null }[]>([]);

  useEffect(() => { installTracker(); }, []);
  useEffect(() => { pageView(path); }, [path]);

  // Gate: known if this device filled out a form, arrived on a personal (?hp=) link, or the server already knows them.
  useEffect(() => {
    let local = false;
    try {
      local = localStorage.getItem("hp_known") === "1";
      if (new URL(location.href).searchParams.get("hp")) { localStorage.setItem("hp_known", "1"); local = true; }
    } catch { /* */ }
    if (local) setKnownState(true);
    let list = ""; try { list = JSON.parse(localStorage.getItem(LS) || "null")?.list ?? ""; } catch { /* */ }
    fetch(`/api/me?v=${visitorId()}&list=${list}`).then((r) => r.json()).then((r) => {
      if (r.known) { setKnownState(true); try { localStorage.setItem("hp_known", "1"); } catch { /* */ } }
      else if (!local) setKnownState(false);
      setFirst(r.first ?? null); setPicks(r.picks ?? []);
    }).catch(() => { if (!local) setKnownState(false); });
  }, []);

  // Restore instantly from this device, then confirm with the server.
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(LS) || "null");
      if (raw?.ids) { setIds(raw.ids); setList(raw.list ?? null); }
      if (raw?.list) {
        fetch(`/api/list?id=${raw.list}&v=${visitorId()}`).then((r) => r.json()).then((r) => {
          if (r?.items && pending.current === 0) { setIds(r.items); setList(r.list); }
        }).catch(() => {});
      }
    } catch { /* ignore */ }
    setReady(true);
  }, []);

  useEffect(() => { if (ready) try { localStorage.setItem(LS, JSON.stringify({ ids, list })); } catch { /* ignore */ } }, [ids, list, ready]);

  const toggle = useCallback(async (id: string, source: string, lot?: string) => {
    const on = !ids.includes(id);
    setIds((cur) => (on ? [...cur, id] : cur.filter((x) => x !== id)));
    if (on) setPulse((p) => p + 1);
    track(on ? "fav_click" : "unfav_click", { lot: id, meta: { source, lotNumber: lot } });
    pending.current++;
    try {
      const r = await fetch("/api/fav", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ v: visitorId(), lot: id, on, source }) }).then((r) => r.json());
      if (r?.list) { setList(r.list); if (pending.current === 1) setIds(r.items); }
    } catch { /* keep optimistic state; it re-syncs next visit */ }
    finally { pending.current--; }
  }, [ids]);

  const value = useMemo<FavState>(() => ({
    ids, list, ready, pulse, known, firstName, picks,
    setKnown: (first) => { setKnownState(true); if (first) setFirst(first); try { localStorage.setItem("hp_known", "1"); } catch { /* */ } },
    has: (id) => ids.includes(id),
    toggle,
    setFromList: (l, i) => { setList(l); setIds(i); },
  }), [ids, list, ready, pulse, toggle, known, firstName, picks]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
