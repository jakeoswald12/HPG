"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3, Dna, Globe, Menu, FileText, Gavel, HandCoins, Handshake, History, Home, LayoutGrid, MessageCircle,
  PenLine, Settings, Users, Wheat, X, type LucideIcon,
} from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon; hint?: string };

// What shows in the top bar on a computer; everything else lives under "More".
const PRIMARY: Item[] = [
  { href: "/", label: "Home", icon: Home, hint: "Overview and shortcuts" },
  { href: "/sale", label: "Sale day", icon: Gavel, hint: "Check-in, clerking, invoices" },
  { href: "/people", label: "People", icon: Users, hint: "Customers and prospects" },
  { href: "/herd", label: "Herd", icon: Wheat, hint: "Every animal, EPDs and pedigree" },
  { href: "/history", label: "Sales history", icon: History, hint: "Every lot, buyer and price" },
  { href: "/descriptions", label: "Descriptions", icon: PenLine, hint: "Sale book write-ups" },
];
const MORE: Item[] = [
  { href: "/brian", label: "Ask", icon: MessageCircle, hint: "Ask a question by voice or text" },
  { href: "/visitors", label: "Website visitors", icon: Globe, hint: "Who's been looking at highpointbulls.com" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, hint: "Herd trends and charts" },
  { href: "/genetics", label: "Genetics", icon: Dna, hint: "Report card, sire lines, matings" },
  { href: "/reports", label: "Reports", icon: FileText, hint: "Balances due, buyer lists" },
  { href: "/credits", label: "Credits", icon: HandCoins, hint: "Credits owed to customers" },
  { href: "/private-treaty", label: "Private treaty", icon: Handshake, hint: "Record a sale outside the auction" },
  { href: "/admin", label: "Admin", icon: Settings, hint: "Access and sale settings" },
];
// The phone's bottom bar: the four things Brian reaches for most, plus everything else.
const TABS: Item[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/brian", label: "Ask", icon: MessageCircle },
  { href: "/people", label: "People", icon: Users },
  { href: "/herd", label: "Herd", icon: Wheat },
];
const ALL = [...PRIMARY, ...MORE];

const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export default function Nav() {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);

  useEffect(() => { setMenu(false); setSheet(false); }, [path]);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc);
  }, [menu]);

  if (path.startsWith("/login") || path.startsWith("/display") || path.includes("/print")) return null;
  const current = ALL.find((i) => isOn(path, i.href)) ?? (path.startsWith("/animals") ? ALL.find((i) => i.href === "/herd") : undefined);

  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-stone-200/70 bg-white/85 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <button onClick={() => setMenu(true)} aria-label="Open menu" className="-ml-2 hidden rounded-xl p-2.5 text-stone-700 transition hover:bg-stone-100 md:block"><Menu className="h-6 w-6" /></button>
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <img src="/icon-192.png" alt="" className="h-9 w-9 rounded-[10px] shadow-sm" />
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight">High Point</span>
              <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-stone-500">Genetics</span>
            </span>
          </Link>
          {current && current.href !== "/" && <span className="hidden items-center gap-3 text-[15px] font-semibold text-stone-700 md:flex"><span className="h-6 w-px bg-stone-200" />{current.label}</span>}
          <div className="flex-1 truncate text-right text-[15px] font-semibold text-stone-700 md:hidden">{current?.label ?? ""}</div>
        </div>
      </header>

      {menu && (
        <div className="no-print fixed inset-0 z-40 hidden md:block">
          <div className="absolute inset-0 bg-stone-900/25 backdrop-blur-[2px]" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-80 flex-col overflow-y-auto bg-white p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between px-2 py-2">
              <span className="text-lg font-bold">Menu</span>
              <button onClick={() => setMenu(false)} className="rounded-full p-2 text-stone-500 hover:bg-stone-100" aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-0.5">{PRIMARY.map((l) => <MenuRow key={l.href} item={l} on={isOn(path, l.href)} />)}</div>
            <div className="mx-3 my-3 h-px bg-stone-100" />
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">Tools</div>
            <div className="space-y-0.5">{MORE.map((l) => <MenuRow key={l.href} item={l} on={isOn(path, l.href)} />)}</div>
          </aside>
        </div>
      )}

      {/* Phone: a bottom tab bar, like a regular app */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/70 bg-white/90 backdrop-blur-xl md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid h-16 grid-cols-5">
          {TABS.map((t) => <Tab key={t.href} item={t} on={isOn(path, t.href) && !sheet} />)}
          <button onClick={() => setSheet((s) => !s)} className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${sheet || (current && !TABS.some((t) => t.href === current.href)) ? "text-brand-700" : "text-stone-500"}`}>
            <LayoutGrid className="h-6 w-6" strokeWidth={1.8} />More
          </button>
        </div>
      </nav>

      {sheet && (
        <div className="no-print fixed inset-0 z-20 bg-stone-900/30 backdrop-blur-[2px] md:hidden" onClick={() => setSheet(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 pb-24 shadow-2xl" style={{ paddingBottom: "calc(88px + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-lg font-bold">Everything</span>
              <button onClick={() => setSheet(false)} className="rounded-full p-2 text-stone-500 hover:bg-stone-100" aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ALL.filter((i) => !TABS.some((t) => t.href === i.href)).map((l) => {
                const I = l.icon;
                return (
                  <Link key={l.href} href={l.href} className={`flex flex-col items-center gap-2 rounded-2xl p-3 text-center text-sm font-medium ${isOn(path, l.href) ? "bg-brand-50 text-brand-700" : "text-stone-700 active:bg-stone-100"}`}>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100"><I className="h-6 w-6" strokeWidth={1.8} /></span>
                    {l.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Tab({ item, on }: { item: Item; on: boolean }) {
  const I = item.icon;
  return (
    <Link href={item.href} className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${on ? "text-brand-700" : "text-stone-500"}`}>
      <I className="h-6 w-6" strokeWidth={on ? 2.2 : 1.8} />{item.label}
    </Link>
  );
}

function MenuRow({ item, on }: { item: Item; on: boolean }) {
  const I = item.icon;
  return (
    <Link href={item.href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition ${on ? "bg-brand-50" : "hover:bg-stone-50"}`}>
      <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${on ? "bg-white text-brand-700" : "bg-stone-100 text-stone-600"}`}><I className="h-[18px] w-[18px]" /></span>
      <span>
        <span className={`block text-[15px] font-semibold ${on ? "text-brand-700" : "text-stone-800"}`}>{item.label}</span>
        {item.hint && <span className="block text-xs text-stone-500">{item.hint}</span>}
      </span>
    </Link>
  );
}
