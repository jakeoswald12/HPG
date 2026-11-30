"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Heart, Play, Share2 } from "lucide-react";
import HeartButton from "@/components/HeartButton";
import BullCard, { BullPhoto, TagBadge } from "@/components/BullCard";
import { useFavorites } from "@/components/Providers";
import { ageLabel, bullHref, EPD_GROUPS, PRIORITIES, priorityScore, similarBulls, titleCase, topCalls, type Bull } from "@/lib/bulls";
import { track } from "@/lib/track";

function embed(url: string) {
  const yt = url.match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}?title=0&byline=0&portrait=0&color=7a1f16`;
  return null;
}

function Gallery({ bull }: { bull: Bull }) {
  const items = [...(bull.video ? [{ kind: "video" as const, src: bull.video }] : []), ...(bull.photo ? [{ kind: "photo" as const, src: bull.photo }] : [])];
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const cur = items[i];
  if (!items.length) return <BullPhoto bull={bull} className="aspect-[3/2] rounded-[28px]" />;
  const go = (d: number) => { setI((x) => (x + d + items.length) % items.length); setPlaying(false); };
  return (
    <div>
      <div className="relative aspect-[3/2] overflow-hidden rounded-[28px] bg-ink">
        {cur.kind === "photo" && <Image src={cur.src} alt={bull.name} fill priority sizes="(max-width:1024px) 100vw, 60vw" className="object-cover" />}
        {cur.kind === "video" && (playing || !bull.photo) ? (
          embed(cur.src)
            ? <iframe src={embed(cur.src)! + "&autoplay=1"} className="absolute inset-0 h-full w-full" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen title={`${bull.name} video`} />
            : <video src={cur.src} className="absolute inset-0 h-full w-full object-cover" controls autoPlay playsInline
                onPlay={() => track("video_play", { lot: bull.id })} onEnded={() => track("video_complete", { lot: bull.id })} />
        ) : cur.kind === "video" ? (
          <button onClick={() => { setPlaying(true); track("video_play", { lot: bull.id, meta: { lot: bull.lot } }); }} className="group absolute inset-0">
            <Image src={bull.photo!} alt="" fill sizes="(max-width:1024px) 100vw, 60vw" className="object-cover opacity-80" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/95 text-oxblood shadow-2xl transition group-hover:scale-110"><Play size={32} fill="currentColor" className="ml-1" /></span>
            </span>
            <span className="absolute bottom-4 left-4 rounded-full bg-ink/70 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur">Watch him move</span>
          </button>
        ) : null}
        {items.length > 1 && (<>
          <button onClick={() => go(-1)} className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 backdrop-blur" aria-label="Previous"><ChevronLeft /></button>
          <button onClick={() => go(1)} className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 backdrop-blur" aria-label="Next"><ChevronRight /></button>
        </>)}
      </div>
      {items.length > 1 && (
        <div className="mt-3 flex gap-2">
          {items.map((it, j) => (
            <button key={j} onClick={() => { setI(j); setPlaying(false); }} className={`relative h-16 w-24 overflow-hidden rounded-xl ring-2 transition ${j === i ? "ring-oxblood" : "ring-transparent opacity-70 hover:opacity-100"}`}>
              {bull.photo && <Image src={bull.photo} alt="" fill sizes="96px" className="object-cover" />}
              {it.kind === "video" && <span className="absolute inset-0 flex items-center justify-center bg-ink/40 text-white"><Play size={18} fill="currentColor" /></span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PctBar({ pct }: { pct?: number }) {
  if (typeof pct !== "number") return <span className="text-dust">—</span>;
  const good = 100 - pct;
  return (
    <span className="flex items-center gap-2">
      <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-hide sm:w-24">
        <motion.span initial={{ width: 0 }} whileInView={{ width: `${good}%` }} viewport={{ once: true }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className={`absolute inset-y-0 left-0 rounded-full ${pct <= 10 ? "bg-oxblood" : pct <= 25 ? "bg-ember/70" : "bg-dust/50"}`} />
      </span>
      <span className={`w-14 text-[12.5px] tabular-nums ${pct <= 10 ? "font-bold text-oxblood" : "text-soil"}`}>Top {pct}%</span>
    </span>
  );
}

export default function BullDetail({ bull, all }: { bull: Bull; all: Bull[] }) {
  const { ids } = useFavorites();
  const start = useRef(Date.now());
  const [showAll, setShowAll] = useState(false);
  const similar = useMemo(() => similarBulls(bull, all, 5), [bull, all]);
  const idx = all.findIndex((b) => b.id === bull.id);
  const prev = all[idx - 1], next = all[idx + 1];
  const calls = topCalls(bull, 4);
  const saved = ids.includes(bull.id);

  // Dwell time on this bull (engaged, visible time only)
  useEffect(() => {
    start.current = Date.now();
    let visibleMs = 0; let since = Date.now();
    const vis = () => { if (document.visibilityState === "hidden") { visibleMs += Date.now() - since; } else since = Date.now(); };
    document.addEventListener("visibilitychange", vis);
    const done = () => {
      const sec = Math.round((visibleMs + (document.visibilityState === "visible" ? Date.now() - since : 0)) / 1000);
      if (sec >= 1) track("bull_dwell", { lot: bull.id, sec: Math.min(sec, 1800), meta: { lot: bull.lot } });
    };
    addEventListener("pagehide", done);
    return () => { document.removeEventListener("visibilitychange", vis); removeEventListener("pagehide", done); done(); };
  }, [bull.id, bull.lot]);

  async function share() {
    const url = location.href;
    track("click", { title: "share_bull", lot: bull.id });
    if (navigator.share) await navigator.share({ title: `Lot ${bull.lot} · ${bull.name}`, url }).catch(() => {});
    else { await navigator.clipboard.writeText(url); alertish("Link copied"); }
  }
  const [toast, setToast] = useState("");
  function alertish(t: string) { setToast(t); setTimeout(() => setToast(""), 1800); }

  const perf = bull.perf ?? {};
  const tiles = [
    ["Birth weight", perf.bw && `${perf.bw} lb`], ["Adj. weaning wt", perf.ww && `${Math.round(perf.ww).toLocaleString()} lb`], ["Adj. yearling wt", perf.yw && `${Math.round(perf.yw).toLocaleString()} lb`],
    ["Scrotal", perf.sc && `${perf.sc} cm`], ["Ultrasound IMF", perf.imf && `${perf.imf}%`], ["Ribeye area", perf.rea && `${perf.rea} sq in`],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <div className="pb-28 lg:pb-0">
      <div className="container-x flex items-center justify-between py-5 text-[14px]">
        <Link href="/bulls" className="inline-flex items-center gap-1.5 font-semibold text-soil hover:text-ink"><ArrowLeft size={16} /> All bulls</Link>
        <div className="flex gap-1">
          {prev && <Link href={bullHref(prev)} className="inline-flex h-10 items-center gap-1 rounded-full px-3 font-semibold text-soil hover:bg-ink/5" data-track="prev_bull"><ChevronLeft size={16} /> Lot {prev.lot}</Link>}
          {next && <Link href={bullHref(next)} className="inline-flex h-10 items-center gap-1 rounded-full px-3 font-semibold text-soil hover:bg-ink/5" data-track="next_bull">Lot {next.lot} <ChevronRight size={16} /></Link>}
        </div>
      </div>

      <section className="container-x grid gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}><Gallery bull={bull} /></motion.div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.08 }}>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-ink px-3 py-1 text-[13px] font-bold text-white">Lot {bull.lot}</span>
            <span className="rounded-full bg-bone px-3 py-1 text-[13px] font-semibold text-soil">{bull.breed}</span>
            {bull.tags && <span className="rounded-full bg-bone px-3 py-1 text-[13px] font-semibold text-soil">{bull.tags}</span>}
            <TagBadge tag={bull.tag} />
          </div>
          {bull.tag === "sleeper" && <p className="mt-3 text-[13.5px] text-soil">💎 <b>Sleeper:</b> his genetics rank near the top of this sale, but he hasn&apos;t drawn much attention yet.</p>}
          {bull.tag === "crowd" && <p className="mt-3 text-[13.5px] text-soil">🔥 <b>Crowd Favorite:</b> one of the most-saved bulls in the offering.</p>}
          <h1 className="mt-4 font-display text-[40px] leading-[1.02] tracking-tight sm:text-[52px]">{bull.name}</h1>
          <dl className="mt-5 grid grid-cols-3 gap-4 border-y border-ink/[0.08] py-5 text-[14px]">
            <div><dt className="text-dust">Born</dt><dd className="mt-0.5 font-semibold">{ageLabel(bull.birth)}</dd></div>
            <div><dt className="text-dust">Tattoo</dt><dd className="mt-0.5 font-semibold">{bull.tattoo ?? "—"}</dd></div>
            <div><dt className="text-dust">Reg. #</dt><dd className="mt-0.5 font-semibold">{bull.reg ?? "—"}</dd></div>
          </dl>
          {calls.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {calls.map((c) => <span key={c.trait} className="rounded-full border border-oxblood/20 bg-oxblood/[0.05] px-3 py-1.5 text-[13px] font-bold text-oxblood">Top {c.pct}% {c.label}</span>)}
            </div>
          )}
          <div className="mt-7 hidden gap-3 lg:flex">
            <HeartButton id={bull.id} lot={bull.lot} source="profile" label className="flex-1" />
            <button onClick={share} className="btn-ghost !px-4" aria-label="Share"><Share2 size={18} /></button>
          </div>
          {saved && <Link href="/favorites" className="mt-3 hidden text-[14px] font-semibold text-oxblood hover:underline lg:inline-block">See all {ids.length} favorites →</Link>}

          {bull.desc && (
            <figure className="mt-8 rounded-3xl bg-bone p-6">
              <p className="eyebrow">Brian&apos;s notes</p>
              <blockquote className="mt-3 font-display text-[19px] leading-relaxed text-soil">{bull.desc}</blockquote>
            </figure>
          )}
        </motion.div>
      </section>

      {/* Pedigree + fit */}
      <section className="container-x mt-14 grid gap-6 lg:grid-cols-2">
        <div className="card p-6 sm:p-7">
          <p className="eyebrow">Pedigree</p>
          <div className="mt-5 grid gap-3 text-[15px]">
            <div className="flex items-center justify-between rounded-2xl bg-bone px-4 py-3"><span className="text-dust">Sire</span><span className="text-right font-semibold">{titleCase(bull.sire)}</span></div>
            <div className="flex items-center justify-between rounded-2xl bg-bone px-4 py-3"><span className="text-dust">Dam</span><span className="text-right font-semibold">{titleCase(bull.dam) || "—"}</span></div>
            <div className="flex items-center justify-between rounded-2xl bg-bone px-4 py-3"><span className="text-dust">Maternal grandsire</span><span className="text-right font-semibold">{titleCase(bull.mgs) || "—"}</span></div>
          </div>
          {perf.genetic && <p className="mt-4 text-[12.5px] text-dust">Genetic conditions: {perf.genetic.replace(/[[\]]/g, "").trim()}</p>}
        </div>
        <div className="card p-6 sm:p-7">
          <p className="eyebrow">How he fits</p>
          <div className="mt-5 grid gap-3.5">
            {PRIORITIES.map((p) => {
              const s = Math.round(priorityScore(bull, p.key));
              return (
                <div key={p.key} className="grid grid-cols-[150px_1fr_36px] items-center gap-3 text-[14px]">
                  <span className="font-semibold text-soil">{p.label}</span>
                  <span className="relative h-2.5 overflow-hidden rounded-full bg-hide">
                    <motion.span initial={{ width: 0 }} whileInView={{ width: `${s}%` }} viewport={{ once: true }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-wheat to-oxblood" />
                  </span>
                  <span className="text-right tabular-nums text-dust">{s}</span>
                </div>
              );
            })}
          </div>
          {!bull.pct && <p className="mt-4 text-[12.5px] text-dust">SimAngus EPDs are in the printed sale book; these scores lean on Brian&apos;s notes until they&apos;re loaded.</p>}
        </div>
      </section>

      {tiles.length > 0 && (
        <section className="container-x mt-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {tiles.map(([l, v]) => (
              <div key={l} className="card p-5"><p className="text-[12.5px] text-dust">{l}</p><p className="mt-1 font-display text-[26px] leading-none">{v}</p></div>
            ))}
          </div>
        </section>
      )}

      {bull.epd && (
        <section className="container-x mt-6">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/[0.07] px-6 py-5">
              <div><p className="eyebrow">Expected progeny differences</p><p className="mt-1 text-[13px] text-dust">American Angus Association{bull.epd_as_of ? ` · as of ${ageLabel(bull.epd_as_of)}` : ""}</p></div>
              <button onClick={() => { setShowAll((s) => !s); track("click", { title: "epd_expand", lot: bull.id }); }} className="text-[14px] font-semibold text-oxblood">{showAll ? "Show key traits" : "Show every trait"}</button>
            </div>
            <div className="grid gap-x-10 p-6 md:grid-cols-2">
              {EPD_GROUPS.map((g) => {
                const traits = g.traits.filter((t) => bull.epd?.[t] !== undefined && (showAll || ["CED", "BW", "WW", "YW", "Milk", "Doc", "HP", "CW", "Marb", "RE", "$M", "$W", "$B", "$C"].includes(t)));
                if (!traits.length) return null;
                return (
                  <div key={g.title} className="mb-4">
                    <p className="mb-2 text-[12px] font-bold tracking-widest text-dust uppercase">{g.title}</p>
                    {traits.map((t) => (
                      <div key={t} className="flex items-center justify-between border-b border-ink/[0.05] py-2 text-[14.5px]">
                        <span className="w-14 font-bold">{t}</span>
                        <span className="w-16 text-right tabular-nums">{bull.epd![t]}</span>
                        <PctBar pct={bull.pct?.[t]} />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Suggestions */}
      {similar.length > 0 && (
        <section className="mt-20 bg-bone py-16">
          <div className="container-x">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">If you like Lot {bull.lot}</p>
                <h2 className="mt-2 font-display text-[34px] leading-tight sm:text-[42px]">You&apos;ll want to look at these, too</h2>
              </div>
              <p className="flex items-center gap-2 text-[14px] text-dust"><Heart size={15} /> Tap the heart to add them to your list</p>
            </div>
            <div className="no-scrollbar -mx-5 mt-8 flex snap-x gap-4 overflow-x-auto px-5 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-5">
              {similar.map((s, i) => (
                <div key={s.bull.id} className="w-[72vw] shrink-0 snap-start sm:w-auto">
                  <BullCard bull={s.bull} reason={s.reason} source="suggestion" compact index={i} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="container-x flex flex-wrap items-center justify-between gap-4 py-14">
        {prev ? <Link href={bullHref(prev)} className="btn-ghost"><ArrowLeft size={18} /> Lot {prev.lot}</Link> : <span />}
        {next && <Link href={bullHref(next)} className="btn-dark">Next: Lot {next.lot} <ArrowRight size={18} /></Link>}
      </section>

      {/* Mobile action bar */}
      <div className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-ink/[0.08] bg-paper/95 p-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2">
          <HeartButton id={bull.id} lot={bull.lot} source="profile_mobile_bar" label className="flex-1" />
          <button onClick={share} className="btn-ghost !min-h-12 !px-4" aria-label="Share"><Share2 size={18} /></button>
          {next && <Link href={bullHref(next)} className="btn-dark !min-h-12 !px-4" aria-label="Next bull"><ArrowRight size={18} /></Link>}
        </div>
      </div>
      {toast && <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-white">{toast}</div>}
    </div>
  );
}
