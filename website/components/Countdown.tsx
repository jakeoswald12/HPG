"use client";
import { useEffect, useState } from "react";

export default function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  if (now === null) return <div className="h-[72px]" />;
  const ms = new Date(to).getTime() - now;
  if (ms <= 0) return <p className="text-[15px] font-semibold text-sage">Thank you to every buyer — see you next year.</p>;
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
  return (
    <div className="flex gap-3" aria-label={`${d} days until the sale`}>
      {[["days", d], ["hrs", h], ["min", m]].map(([l, v]) => (
        <div key={l as string} className="min-w-[72px] rounded-2xl bg-bone px-3 py-3 text-center">
          <div className="font-display text-[30px] leading-none tabular-nums">{v}</div>
          <div className="mt-1 text-[11px] font-semibold tracking-widest text-dust uppercase">{l}</div>
        </div>
      ))}
    </div>
  );
}
