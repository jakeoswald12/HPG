"use client";
import Link from "next/link";
import Image from "next/image";
import { Play } from "lucide-react";
import HeartButton from "@/components/HeartButton";
import { bullHref, keyStats, TAGS, topCalls, titleCase, type Bull } from "@/lib/bulls";

export function TagBadge({ tag, className = "" }: { tag: Bull["tag"]; className?: string }) {
  if (!tag) return null;
  return (
    <span title={TAGS[tag].hint} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold shadow-sm ${tag === "crowd" ? "bg-oxblood text-white" : "bg-wheat text-ink"} ${className}`}>
      {tag === "crowd" ? "🔥" : "💎"} {TAGS[tag].label}
    </span>
  );
}

export function BullPhoto({ bull, className = "", sizes = "(max-width: 768px) 100vw, 33vw", priority = false }: { bull: Bull; className?: string; sizes?: string; priority?: boolean }) {
  return (
    <div className={`relative overflow-hidden bg-hide ${className}`}>
      {bull.photo ? (
        <Image src={bull.photo} alt={bull.name} fill sizes={sizes} priority={priority} className="object-cover transition duration-700 ease-out-soft group-hover:scale-[1.04]" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-hide to-bone text-dust">
          <svg viewBox="0 0 120 60" className="w-2/5 opacity-30" fill="currentColor" aria-hidden><path d="M14 30c0-8 6-14 16-15l46-2c8 0 12-6 18-6 3 0 6 2 7 6l3 6c2 1 4 3 4 6s-2 5-5 5l-6 1-3 8v14h-6l-2-12H34l-3 12h-6l-1-14c-6-1-10-5-10-9Z" /></svg>
          <span className="mt-2 text-[11px] font-semibold tracking-[0.2em] uppercase">Lot {bull.lot}</span>
        </div>
      )}
    </div>
  );
}

export default function BullCard({ bull, source, match, reason, compact = false, index = 0 }: {
  bull: Bull; source: string; match?: number; reason?: string; compact?: boolean; index?: number;
}) {
  const stats = keyStats(bull);
  const calls = topCalls(bull, compact ? 1 : 2);
  return (
    <Link href={bullHref(bull)} data-track="bull_card" data-lot={bull.id} data-track-meta={JSON.stringify({ source, lot: bull.lot, position: index })}
      className="group card relative flex flex-col overflow-hidden transition duration-500 ease-out-soft hover:-translate-y-1 hover:shadow-[0_24px_60px_-30px_rgba(28,26,22,.45)]">
      <div className="relative">
        <BullPhoto bull={bull} className={compact ? "aspect-[4/3]" : "aspect-[3/2]"} />
        <div className="absolute left-3 top-3 flex gap-1.5">
          <span className="rounded-full bg-ink/80 px-2.5 py-1 text-[12px] font-bold text-white backdrop-blur">Lot {bull.lot}</span>
          {bull.video && <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 text-[11px] font-bold text-ink"><Play size={11} fill="currentColor" /> Video</span>}
          <TagBadge tag={bull.tag} />
        </div>
        <div className="absolute right-3 top-3"><HeartButton id={bull.id} lot={bull.lot} source={source} size={compact ? "sm" : "md"} /></div>
        {typeof match === "number" && match > 0 && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[12px] font-bold text-oxblood shadow-sm">{match}% match</span>
        )}
      </div>
      <div className={`flex flex-1 flex-col ${compact ? "p-4" : "p-5"}`}>
        {reason && <p className="mb-1.5 text-[12px] font-semibold text-sage">{reason}</p>}
        <h3 className={`font-display leading-tight text-ink ${compact ? "text-[18px]" : "text-[21px]"}`}>{bull.name}</h3>
        <p className="mt-1 truncate text-[13px] text-dust">{bull.breed} · by {titleCase(bull.sire)}</p>
        <dl className={`mt-3 grid grid-cols-2 gap-2 ${compact ? "text-[12.5px]" : "text-[13px]"}`}>
          {stats.map((s) => (
            <div key={s.label}><dt className="text-dust">{s.label}</dt><dd className="font-semibold text-ink">{s.value}</dd></div>
          ))}
        </dl>
        {calls.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {calls.map((c) => <span key={c.trait} className="rounded-full bg-bone px-2.5 py-1 text-[11.5px] font-semibold text-soil">Top {c.pct}% {c.label}</span>)}
          </div>
        )}
      </div>
    </Link>
  );
}
