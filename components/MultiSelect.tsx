"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

/* A dropdown where you can tick several options. Used for contact statuses (on a profile and as the People filter). */

export type MultiOption = { key: string; label: string; hint?: string; disabled?: boolean; dot?: string };

export default function MultiSelect({ value, onChange, options, placeholder, summary, className = "", align = "left" }: {
  value: string[]; onChange: (v: string[]) => void; options: MultiOption[]; placeholder: string;
  summary?: (selected: MultiOption[]) => ReactNode; className?: string; align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const selected = options.filter((o) => value.includes(o.key));
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((v) => v !== k) : options.map((o) => o.key).filter((o) => o === k || value.includes(o)));
  return (
    <div ref={ref} className={`relative ${className}`}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className={`flex min-h-9 w-full items-center gap-2 rounded-lg border bg-white px-3 py-1.5 text-left text-sm shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition ${open ? "border-stone-300 ring-4 ring-stone-100" : "border-stone-200 hover:border-stone-300"}`}>
        <span className="min-w-0 flex-1 truncate">{selected.length ? (summary ? summary(selected) : selected.map((s) => s.label).join(", ")) : <span className="text-stone-500">{placeholder}</span>}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="listbox" aria-multiselectable className={`absolute z-30 mt-1 min-w-full w-max max-w-72 rounded-lg border border-stone-200 bg-white p-1 shadow-lg ${align === "right" ? "right-0" : "left-0"}`}>
          {options.map((o) => {
            const on = value.includes(o.key);
            return (
              <button key={o.key} type="button" role="option" aria-selected={on} disabled={o.disabled} onClick={() => toggle(o.key)}
                className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent">
                <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-sel bg-sel text-white" : "border-stone-300 bg-white"}`}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-medium text-stone-800">{o.dot && <span className={`h-2 w-2 rounded-full ${o.dot}`} />}{o.label}</span>
                  {o.hint && <span className="block text-xs text-stone-500">{o.hint}</span>}
                </span>
              </button>
            );
          })}
          {value.length > 0 && <button type="button" onClick={() => onChange([])} className="mt-1 w-full rounded-md border-t border-stone-100 px-2.5 py-2 text-left text-xs text-stone-500 hover:bg-stone-100">Clear</button>}
        </div>
      )}
    </div>
  );
}
