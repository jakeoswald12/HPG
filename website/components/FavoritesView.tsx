"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Copy, Gavel, Heart, Loader2, Mail, MessageSquare, Printer, Send, Sparkles, UserPlus, X } from "lucide-react";
import { SALE } from "@/lib/config";
import BullCard from "@/components/BullCard";
import { useFavorites } from "@/components/Providers";
import { similarBulls, type Bull } from "@/lib/bulls";
import { track, visitorId } from "@/lib/track";

type Mode = null | "email" | "text" | "friend";

function ShareSheet({ mode, list, onClose }: { mode: Exclude<Mode, null>; list: string; onClose: () => void }) {
  const [f, setF] = useState({ first: "", last: "", email: "", phone: "", fromName: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [friendBy, setFriendBy] = useState<"text" | "email">("text");
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem("hp_contact") || "null"); if (s) setF((o) => ({ ...o, first: s.first ?? "", last: s.last ?? "", email: mode === "friend" ? "" : s.email ?? "", phone: mode === "friend" ? "" : s.phone ?? "", fromName: s.first ?? "" })); } catch { /* */ } }, [mode]);
  const channel = mode === "friend" ? friendBy : mode;
  const url = `${location.origin}/list/${list}`;

  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const body = { v: visitorId(), list, channel, self: mode !== "friend", first: f.first, last: f.last, email: channel === "email" ? f.email : undefined, phone: channel === "text" ? f.phone : undefined, fromName: f.fromName };
    const r = await fetch("/api/share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ error: "Connection problem" }));
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    if (mode !== "friend") try { localStorage.setItem("hp_contact", JSON.stringify({ ...JSON.parse(localStorage.getItem("hp_contact") || "{}"), first: f.first, last: f.last, ...(f.email && { email: f.email }), ...(f.phone && { phone: f.phone }) })); } catch { /* */ }
    if (!r.sent) {
      // No email/text service connected yet: hand off to the visitor's own Mail or Messages app.
      const who = mode === "friend" ? `${f.fromName || "A friend"} shared` : "My";
      const msg = `${who} High Point Genetics bull list: ${url}`;
      location.href = channel === "text" ? `sms:${f.phone}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(msg)}` : `mailto:${f.email}?subject=${encodeURIComponent("High Point Genetics bull list")}&body=${encodeURIComponent(msg)}`;
    }
    setDone(channel === "text" ? f.phone : f.email);
  }

  const title = mode === "email" ? "Email me my list" : mode === "text" ? "Text me my list" : "Send to a friend or partner";
  return (
    <motion.div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 p-0 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="w-full max-w-md rounded-t-[28px] bg-paper p-6 shadow-2xl sm:rounded-[28px] sm:p-8">
        <div className="flex items-start justify-between"><h3 className="font-display text-[26px] leading-tight">{title}</h3><button onClick={onClose} className="-mr-2 -mt-1 p-2 text-dust"><X /></button></div>
        {done ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage/15 text-sage"><Check size={28} /></div>
            <p className="mt-4 text-[16px] text-soil">Sent to <b>{done}</b>. The link opens on any phone or computer — no login needed.</p>
            <button onClick={onClose} className="btn mt-6 w-full">Done</button>
          </div>
        ) : (
          <form onSubmit={send} className="mt-5 grid gap-3">
            {mode === "friend" ? (<>
              <div className="grid grid-cols-2 gap-2 rounded-full bg-bone p-1">
                {(["text", "email"] as const).map((c) => <button type="button" key={c} onClick={() => setFriendBy(c)} className={`rounded-full py-2.5 text-[14px] font-semibold transition ${friendBy === c ? "bg-white shadow-sm" : "text-dust"}`}>{c === "text" ? "Text" : "Email"}</button>)}
              </div>
              {friendBy === "text"
                ? <input required type="tel" inputMode="tel" placeholder="Their cell number" className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                : <input required type="email" placeholder="Their email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}
              <input placeholder="Your first name (so they know it's from you)" className="field" value={f.fromName} onChange={(e) => setF({ ...f, fromName: e.target.value })} />
            </>) : (<>
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="First name" autoComplete="given-name" className="field" value={f.first} onChange={(e) => setF({ ...f, first: e.target.value })} />
                <input required placeholder="Last name" autoComplete="family-name" className="field" value={f.last} onChange={(e) => setF({ ...f, last: e.target.value })} />
              </div>
              {mode === "text"
                ? <input required type="tel" inputMode="tel" autoComplete="tel" placeholder="Cell number" className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                : <input required type="email" inputMode="email" autoComplete="email" placeholder="Email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}
              <p className="text-[13px] text-dust">We&apos;ll send a private link to this exact list. Open it anytime, on any device.</p>
            </>)}
            {err && <p className="text-[14px] font-semibold text-ember">{err}</p>}
            <button disabled={busy} className="btn mt-2 w-full">{busy ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />} Send link</button>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}

export default function FavoritesView({ bulls, listId, ownerName, shared = false }: { bulls: Bull[]; listId?: string; ownerName?: string | null; shared?: boolean }) {
  const fav = useFavorites();
  const [sharedIds, setSharedIds] = useState<string[] | null>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [copied, setCopied] = useState(false);
  const [adopting, setAdopting] = useState(false);
  const [mine, setMine] = useState(!shared);

  useEffect(() => {
    if (!shared || !listId) return;
    fetch(`/api/list?id=${listId}&v=${visitorId()}`).then((r) => r.json()).then((r) => {
      if (!r) return setSharedIds([]);
      setSharedIds(r.items);
      if (r.mine) setMine(true);
    });
  }, [shared, listId]);

  const ids = shared && !mine ? sharedIds ?? [] : fav.ids;
  const list = shared && !mine ? listId! : fav.list;
  const picked = useMemo(() => ids.map((id) => bulls.find((b) => b.id === id)).filter(Boolean) as Bull[], [ids, bulls]);
  const brianPicks = useMemo(() => (mine ? fav.picks : []).map((p) => ({ bull: bulls.find((b) => b.id === p.lot), note: p.note })).filter((x) => x.bull) as { bull: Bull; note: string | null }[], [fav.picks, bulls, mine]);

  // "Because you saved…" — kin and look-alikes of everything on the list, not already saved.
  const recs = useMemo(() => {
    const seen = new Set(fav.ids); const out = new Map<string, { bull: Bull; reason: string; score: number }>();
    picked.forEach((p) => similarBulls(p, bulls, 6).forEach((s) => {
      if (seen.has(s.bull.id)) return;
      const cur = out.get(s.bull.id);
      const reason = `${s.reason} to Lot ${p.lot}`;
      out.set(s.bull.id, { bull: s.bull, reason: cur ? cur.reason : reason, score: (cur?.score ?? 0) + s.score });
    }));
    return [...out.values()].sort((a, b) => b.score - a.score).slice(0, 8);
  }, [picked, bulls, fav.ids]);

  useEffect(() => { if (picked.length) track("favorites_view", { meta: { count: picked.length, shared: shared && !mine } }); }, [picked.length, shared, mine]);

  const copy = async () => {
    if (!list) return;
    const url = `${location.origin}/list/${list}`;
    if (navigator.share && /Mobi|iPhone|Android/.test(navigator.userAgent)) await navigator.share({ title: "My High Point Genetics bull list", url }).catch(() => {});
    else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    track("share_list", { meta: { channel: "link" } });
  };
  const adopt = async () => {
    setAdopting(true);
    const r = await fetch("/api/list", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: listId, v: visitorId() }) }).then((r) => r.json()).catch(() => null);
    if (r?.list) { fav.setFromList(r.list, r.items); setMine(true); }
    setAdopting(false);
  };

  if (shared && !mine && sharedIds === null) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="animate-spin text-dust" /></div>;

  return (
    <div>
      <section className="container-x py-10 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow">{shared && !mine ? "Shared list" : "Your short list"}</p>
            <h1 className="mt-3 font-display text-[40px] leading-[1.05] sm:text-[54px]">
              {shared && !mine ? `${ownerName ? `${ownerName}'s` : "A"} favorite bulls` : "My favorites"}
              {picked.length > 0 && <span className="ml-3 align-middle font-sans text-[18px] font-semibold text-dust">{picked.length} bull{picked.length === 1 ? "" : "s"}</span>}
            </h1>
          </div>
          {shared && !mine && picked.length > 0 && (
            <button onClick={adopt} disabled={adopting} className="btn">{adopting ? <Loader2 className="animate-spin" size={18} /> : <Heart size={18} />} Save all to my favorites</button>
          )}
        </div>

        {mine && picked.length > 0 && list && (
          <div className="no-print mt-7 flex flex-wrap gap-2">
            <Link href={`/list/${list}/print`} target="_blank" className="btn-dark" data-track="list_print"><Printer size={18} /> Print / save PDF</Link>
            <button onClick={() => { setMode("email"); track("click", { title: "list_email_open" }); }} className="btn-ghost"><Mail size={18} /> Email to me</button>
            <button onClick={() => { setMode("text"); track("click", { title: "list_text_open" }); }} className="btn-ghost"><MessageSquare size={18} /> Text to me</button>
            <button onClick={() => { setMode("friend"); track("click", { title: "list_friend_open" }); }} className="btn-ghost"><UserPlus size={18} /> Send to a friend</button>
            <button onClick={copy} className="btn-ghost">{copied ? <Check size={18} /> : <Copy size={18} />} {copied ? "Copied" : "Copy link"}</button>
          </div>
        )}

        {picked.length === 0 ? (
          <div className="mt-12 rounded-[32px] border-2 border-dashed border-ink/10 px-6 py-20 text-center">
            <Heart size={40} className="mx-auto text-oxblood/40" />
            <p className="mt-5 font-display text-[28px]">{shared && !mine ? "This list is empty." : "No favorites yet."}</p>
            <p className="mx-auto mt-2 max-w-md text-[16px] text-soil">Tap the heart on any bull to save him here. Your list stays on this device — no account needed — and you can text it to yourself anytime.</p>
            <Link href="/bulls?start=1" className="btn mt-8" data-track="cta_find_bulls" data-track-meta='{"where":"favorites_empty"}'>Find bulls for my herd <ArrowRight size={18} /></Link>
          </div>
        ) : (
          <motion.div layout className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <AnimatePresence>
              {picked.map((b, i) => (
                <motion.div key={b.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
                  <BullCard bull={b} source={shared && !mine ? "shared_list" : "favorites"} compact index={i} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
        {brianPicks.length > 0 && (
          <div className="mt-14">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink font-display text-[18px] text-white">B</span>
              <div><h2 className="font-display text-[28px] leading-tight">Brian&apos;s suggestions</h2><p className="text-[14px] text-dust">Bulls Brian picked out for you{fav.firstName ? `, ${fav.firstName}` : ""}. Tap the heart to add one to your list.</p></div>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {brianPicks.map((p, i) => <BullCard key={p.bull.id} bull={p.bull} reason={p.note ? `“${p.note}”` : "Brian's pick for you"} source="brian_pick" compact index={i} />)}
            </div>
          </div>
        )}

        {mine && picked.length > 0 && (
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-ink p-6 text-bone sm:p-8">
            <div className="flex items-center gap-4"><Gavel className="shrink-0 text-wheat" size={28} /><div><p className="font-display text-[22px]">Can&apos;t make it to Osceola?</p><p className="text-[14px] text-bone/70">Register with {SALE.onlineBidding.name} ahead of time and bid on your list live from home.</p></div></div>
            <a href={SALE.onlineBidding.registerUrl} target="_blank" rel="noreferrer" className="btn" data-track="dvauction_register" data-track-meta='{"where":"favorites"}'>Register to bid online</a>
          </div>
        )}

        {mine && picked.length > 0 && picked.length < 8 && (
          <p className="mt-8 rounded-2xl bg-bone px-5 py-4 text-[15px] text-soil"><b>Tip:</b> Most buyers come to sale day with 10–20 bulls marked. Good bulls sell fast — a deeper list means you&apos;ve always got a next choice.</p>
        )}
      </section>

      {recs.length > 0 && (
        <section className="bg-bone py-16">
          <div className="container-x">
            <p className="eyebrow flex items-center gap-2"><Sparkles size={14} /> Picked from your list</p>
            <h2 className="mt-2 font-display text-[34px] leading-tight sm:text-[42px]">Bulls that go with the ones you saved</h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {recs.map((r, i) => <BullCard key={r.bull.id} bull={r.bull} reason={r.reason} source="favorites_recs" compact index={i} />)}
            </div>
          </div>
        </section>
      )}

      <AnimatePresence>{mode && list && <ShareSheet mode={mode} list={list} onClose={() => setMode(null)} />}</AnimatePresence>
    </div>
  );
}
