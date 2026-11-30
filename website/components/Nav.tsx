"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Heart, Menu, X } from "lucide-react";
import Logo from "@/components/Logo";
import { useFavorites } from "@/components/Providers";

const LINKS = [
  { href: "/bulls", label: "The Bulls" },
  { href: "/bull-sale", label: "Sale Day" },
  { href: "/about", label: "Our Story" },
  { href: "/herd-sires", label: "Herd Sires" },
  { href: "/photos", label: "Photos" },
  { href: "/contact", label: "Contact" },
];

export default function Nav() {
  const path = usePathname();
  const { ids, pulse } = useFavorites();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const overHero = (path === "/" || path === "/about" || path === "/bull-sale") && !scrolled && !open;

  useEffect(() => {
    const on = () => setScrolled(scrollY > 24);
    on(); addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  if (path.startsWith("/list/") && path.endsWith("/print")) return null;

  return (
    <>
      <header className={`no-print fixed inset-x-0 top-0 z-50 transition-all duration-500 ${overHero ? "bg-transparent" : "border-b border-ink/[0.06] bg-paper/85 backdrop-blur-xl"}`}>
        <div className="container-x flex h-[72px] items-center justify-between gap-4">
          <Link href="/" aria-label="High Point Genetics home" data-track="nav_logo"><Logo light={overHero} className="h-10 w-auto sm:h-11" /></Link>
          <nav className="hidden items-center gap-1 lg:flex">
            {LINKS.map((l) => {
              const active = path === l.href || (l.href !== "/" && path.startsWith(l.href));
              return (
                <Link key={l.href} href={l.href} data-track="nav" data-track-meta={JSON.stringify({ to: l.href })}
                  className={`relative rounded-full px-3.5 py-2 text-[14px] font-semibold transition ${overHero ? "text-white/85 hover:text-white" : active ? "text-ink" : "text-soil/80 hover:text-ink"}`}>
                  {l.label}
                  {active && <motion.span layoutId="nav-dot" className={`absolute inset-x-3.5 -bottom-0.5 h-[2px] rounded-full ${overHero ? "bg-white" : "bg-oxblood"}`} />}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/favorites" data-track="nav_favorites" aria-label={`My favorites (${ids.length})`}
              className={`relative inline-flex h-11 items-center gap-2 rounded-full px-3.5 text-[14px] font-semibold transition ${overHero ? "text-white hover:bg-white/10" : "text-ink hover:bg-ink/5"}`}>
              <motion.span key={`p${pulse}`} animate={pulse ? { scale: [1, 1.3, 1] } : {}} transition={{ duration: 0.45 }} className="relative inline-flex h-7 w-7 items-center justify-center">
                <Heart size={28} strokeWidth={1.8} fill={ids.length ? "currentColor" : "none"} className={`absolute inset-0 ${ids.length ? (overHero ? "text-white" : "text-oxblood") : ""}`} />
                {ids.length > 0 && <span className={`relative -mt-0.5 text-[11px] font-bold tabular-nums ${overHero ? "text-ink" : "text-white"}`}>{ids.length > 99 ? "99" : ids.length}</span>}
              </motion.span>
              <span className="hidden sm:inline">Favorites</span>
            </Link>
            <Link href="/catalog" data-track="cta_view_catalog" data-track-meta='{"where":"nav"}' className={`hidden sm:inline-flex ${overHero ? "btn-light" : "btn"} !min-h-11 !px-5 !text-[14px]`}>View catalog</Link>
            <button className={`inline-flex h-11 w-11 items-center justify-center rounded-full lg:hidden ${overHero ? "text-white" : "text-ink"}`} onClick={() => setOpen((o) => !o)} aria-label="Menu">
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-paper pt-[88px] lg:hidden">
            <nav className="container-x flex flex-col">
              {[...LINKS, { href: "/favorites", label: `My favorites${ids.length ? ` (${ids.length})` : ""}` }].map((l, i) => (
                <motion.div key={l.href} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i }}>
                  <Link href={l.href} className="block border-b border-ink/10 py-4 font-display text-[30px] text-ink">{l.label}</Link>
                </motion.div>
              ))}
              <Link href="/catalog" className="btn mt-8 w-full" data-track="cta_view_catalog" data-track-meta='{"where":"mobile_menu"}'>View the catalog</Link>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
