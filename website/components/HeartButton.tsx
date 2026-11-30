"use client";
import { Heart } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useFavorites } from "@/components/Providers";

export default function HeartButton({ id, lot, source, size = "md", label = false, className = "" }: {
  id: string; lot?: string; source: string; size?: "sm" | "md" | "lg"; label?: boolean; className?: string;
}) {
  const { has, toggle } = useFavorites();
  const on = has(id);
  const dim = size === "lg" ? "h-14 w-14" : size === "sm" ? "h-9 w-9" : "h-11 w-11";
  const icon = size === "lg" ? 26 : size === "sm" ? 17 : 21;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Remove from favorites" : "Save to favorites"}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(id, source, lot); }}
      className={`group relative inline-flex shrink-0 items-center justify-center gap-2 rounded-full transition duration-300 ${label ? "h-12 px-5 text-[15px] font-semibold" : dim} ${
        on ? "bg-oxblood text-white shadow-[0_8px_22px_-8px_rgba(122,31,22,.8)]" : "bg-white/90 text-ink shadow-sm ring-1 ring-ink/10 backdrop-blur hover:ring-oxblood/40"
      } ${className}`}
    >
      <motion.span key={on ? "on" : "off"} initial={{ scale: on ? 0.4 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }} className="inline-flex">
        <Heart size={icon} strokeWidth={2.2} fill={on ? "currentColor" : "none"} className={on ? "" : "group-hover:text-oxblood"} />
      </motion.span>
      {label && <span>{on ? "Saved to favorites" : "Save to favorites"}</span>}
      <AnimatePresence>
        {on && (
          <motion.span initial={{ opacity: 0.6, scale: 0.6 }} animate={{ opacity: 0, scale: 2.2 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-oxblood" />
        )}
      </AnimatePresence>
    </button>
  );
}
