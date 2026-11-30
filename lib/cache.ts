"use client";
import { useEffect, useState } from "react";

/* App-wide data cache, so tabs don't reload every time you open them.
   - The first load of each thing happens once (most are preloaded in the background when the app opens).
   - Opening a tab again shows the saved copy instantly, then quietly checks for changes if the copy is
     more than STALE old, and swaps in the fresh data when it arrives.
   Kept in memory for this browser tab only. */

const STALE = 2 * 60_000;
type Entry = { value?: unknown; at: number; loading?: Promise<unknown> };
const store = new Map<string, Entry>();
const listeners = new Map<string, Set<(v: unknown) => void>>();

export function peek<T>(key: string): T | undefined { return store.get(key)?.value as T | undefined; }

/** Load (or reuse) a value. `force` reloads even if fresh. */
export function load<T>(key: string, loader: () => Promise<T>, force = false): Promise<T> {
  const e = store.get(key);
  if (e?.loading) return e.loading as Promise<T>;
  if (e && "value" in e && !force && Date.now() - e.at < STALE) return Promise.resolve(e.value as T);
  const p = loader().then((v) => {
    store.set(key, { value: v, at: Date.now() });
    listeners.get(key)?.forEach((f) => f(v));
    return v;
  }).catch((err) => { const cur = store.get(key); if (cur) delete cur.loading; throw err; });
  store.set(key, { ...(e ?? { at: 0 }), loading: p });
  return p;
}

/** Throw away a saved copy (after an edit) and fetch it again for anyone looking at it. */
export function invalidate(key: string, loader?: () => Promise<unknown>) {
  const e = store.get(key);
  if (e) e.at = 0;
  if (loader) load(key, loader, true).catch(() => {});
}

/** Use cached data in a component. Returns undefined only on the very first load. */
export function useCached<T>(key: string | null, loader: () => Promise<T>): T | undefined {
  const [v, setV] = useState<T | undefined>(() => (key ? peek<T>(key) : undefined));
  useEffect(() => {
    if (!key) return;
    setV(peek<T>(key));
    const set = (x: unknown) => setV(x as T);
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(set);
    load(key, loader).then(setV).catch(() => {});
    return () => { listeners.get(key)?.delete(set); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}
