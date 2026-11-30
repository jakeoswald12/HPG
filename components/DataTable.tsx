"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/* Shared pieces for the CRM-style list pages (People, Herd).
   On desktop the whole page fits one screen: toolbar on top, a table that scrolls inside itself
   (header row stays put), and the page buttons pinned underneath. Phones scroll the page normally. */

export const PAGE_SIZE = 50;

/** The page shell: fills the screen height on desktop. */
export function ListPage({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4 px-4 py-6 md:px-5 md:h-dvh md:py-8">{children}</div>;
}

/** One pill split into sections; tap a section to pick it. A charcoal highlight slides and stretches
    from the old choice to the new one. `size="sm"` is the compact version used inside charts. */
export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label?: string; size?: "md" | "sm" }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  const [animate, setAnimate] = useState(false);
  const idx = options.findIndex(([k]) => k === value);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const b = el.querySelectorAll<HTMLElement>("[data-seg]")[idx];
      setBox(b ? { x: b.offsetLeft, w: b.offsetWidth } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [idx, options]);
  // No slide on first paint, only when the choice changes.
  useEffect(() => { if (box && !animate) requestAnimationFrame(() => setAnimate(true)); }, [box, animate]);
  const pad = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm";
  return (
    <div ref={wrap} role="radiogroup" aria-label={label} className="relative inline-flex shrink-0 rounded-lg border border-stone-200 bg-white p-0.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      {box && (
        <span aria-hidden className={`absolute bottom-0.5 left-0 top-0.5 rounded-md bg-sel shadow-sm ${animate ? "transition-[transform,width] duration-[380ms] ease-[cubic-bezier(0.34,1.32,0.64,1)]" : ""}`}
          style={{ transform: `translateX(${box.x}px)`, width: box.w }} />
      )}
      {options.map(([k, l], i) => {
        const on = i === idx;
        const nearOn = on || i - 1 === idx;
        return (
          <button key={k} type="button" role="radio" aria-checked={on} data-seg onClick={() => onChange(k)}
            className={`relative z-[1] whitespace-nowrap rounded-md font-medium transition-colors duration-200 ${pad} ${on ? "text-white" : "text-stone-600 hover:text-stone-900"}`}>
            {/* thin divider between sections; fades out next to the highlight */}
            {i > 0 && <span aria-hidden className={`absolute -left-px top-1/2 h-4 w-px -translate-y-1/2 bg-stone-200 transition-opacity duration-200 ${nearOn ? "opacity-0" : "opacity-100"}`} />}
            {l}
          </button>
        );
      })}
    </div>
  );
}

/** The scrolling table area. Put a <table className="grid-t"> inside. Jumps back to the top when `resetKey` changes. */
export function TableBox({ children, resetKey }: { children: ReactNode; resetKey?: unknown }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: 0 }); }, [resetKey]);
  return <div ref={ref} className="table-wrap table-fill md:min-h-0 md:flex-1 md:overflow-auto">{children}</div>;
}

/** "1–50 of 2,933" plus Previous / Next, pinned under the table. */
export function Pager({ page, total, onPage, noun }: { page: number; total: number; onPage: (p: number) => void; noun: string }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total ? page * PAGE_SIZE + 1 : 0;
  const to = Math.min(total, (page + 1) * PAGE_SIZE);
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 text-sm text-stone-500">
      <span>{total ? `${from.toLocaleString()}–${to.toLocaleString()} of ${total.toLocaleString()} ${noun}` : `No ${noun}`}</span>
      <div className="flex items-center gap-2">
        <span className="hidden sm:inline">Page {page + 1} of {pages}</span>
        <button className="btn-ghost min-h-9 px-3 py-1.5 text-sm" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" />Previous</button>
        <button className="btn-ghost min-h-9 px-3 py-1.5 text-sm" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Next page">Next<ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
