"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useMe } from "@/lib/hooks";
import { refreshHerd } from "@/lib/animals";
import {
  BarChart3, BookOpen, Dna, Menu, FileText, Gavel, HandCoins, Handshake, History, LayoutGrid, Lightbulb, MessageCircle,
  PenLine, Settings, Users, Wheat, X, type LucideIcon,
} from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon; hint?: string };

// Main pages, then tools. The phone's bottom bar shows TABS; everything else is under More.
const PRIMARY: Item[] = [
  { href: "/", label: "Ask", icon: MessageCircle, hint: "Ask anything by voice or text" },
  { href: "/people", label: "People", icon: Users, hint: "Customers and prospects" },
  { href: "/herd", label: "Herd", icon: Wheat, hint: "Every animal, EPDs and pedigree" },
  { href: "/sale", label: "Sale day", icon: Gavel, hint: "Check-in, clerking, invoices, private treaty" },
  { href: "/history", label: "Sales history", icon: History, hint: "Every lot, buyer and price" },
  { href: "/descriptions", label: "Descriptions", icon: PenLine, hint: "Sale book write-ups" },
  { href: "/catalogs", label: "Sale books", icon: BookOpen, hint: "Flip through past sale catalogs" },
];
const MORE: Item[] = [
  { href: "/analytics", label: "Analytics", icon: BarChart3, hint: "Herd trends and charts" },
  { href: "/genetics", label: "Genetics", icon: Dna, hint: "Report card, sire lines, matings" },
  { href: "/insights", label: "Insights", icon: Lightbulb, hint: "Research reports on sales and the herd" },
  { href: "/reports", label: "Reports", icon: FileText, hint: "Balances due, buyer lists" },
  { href: "/credits", label: "Credits", icon: HandCoins, hint: "Credits owed to customers" },
  { href: "/admin", label: "Admin", icon: Settings, hint: "Access and sale settings" },
];
const TABS: Item[] = [
  { href: "/", label: "Ask", icon: MessageCircle },
  { href: "/people", label: "People", icon: Users },
  { href: "/herd", label: "Herd", icon: Wheat },
];
// Phone "More" panel, three across: Insights, Analytics, Genetics / Sale books, Reports, Sales history / Credits, Descriptions, Sale day / Admin.
const SHEET_ORDER = ["/insights", "/analytics", "/genetics", "/catalogs", "/reports", "/history", "/credits", "/descriptions", "/sale", "/admin"];
const ALL = [...PRIMARY, ...MORE, { href: "/private-treaty", label: "Private treaty", icon: Handshake }];

const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export default function Nav() {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);
  const me = useMe();
  const tools = MORE.filter((i) => i.href !== "/admin" || (me?.staff && !me.hideAdmin));

  // Load the herd quietly in the background so the Herd tab opens instantly.
  useEffect(() => {
    if (!me?.staff) return;
    const go = () => { refreshHerd(); };
    const w = window as unknown as { requestIdleCallback?: (f: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(go); else setTimeout(go, 1500);
  }, [me?.staff]);

  useEffect(() => { setMenu(false); setSheet(false); }, [path]);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc);
  }, [menu]);

  if (path.startsWith("/login") || path.startsWith("/display") || path.includes("/print")) return null;
  const current = ALL.find((i) => isOn(path, i.href)) ?? (path.startsWith("/animals") ? ALL.find((i) => i.href === "/herd") : undefined);
  const title = path.startsWith("/sale/") ? (path.includes("/checkin") ? "Check-in" : path.includes("/clerk") ? "Clerk" : path.includes("/invoices") ? "Invoices" : "Sale day")
    : path.startsWith("/herd/import") ? "Load herd data" : path === "/descriptions" ? "Bull descriptions" : path === "/visitors" ? "Website visitors" : current?.label ?? "";

  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-stone-200/70 bg-white/85 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <button onClick={() => setMenu(true)} aria-label="Open menu" className="-ml-2 hidden rounded-xl p-2.5 text-stone-700 transition hover:bg-stone-100 md:block"><Menu className="h-6 w-6" /></button>
          <Link href="/" className="shrink-0" aria-label="High Point Genetics">
            <img src="/icon-192.png" alt="" className="h-9 w-9 rounded-[10px] shadow-sm" />
          </Link>
          <span className="truncate text-xl font-bold tracking-tight text-stone-900">{title}</span>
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
            <div className="space-y-0.5">{tools.map((l) => <MenuRow key={l.href} item={l} on={isOn(path, l.href)} />)}</div>
          </aside>
        </div>
      )}

      {/* Phone: a bottom tab bar, like a regular app */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/70 bg-white/90 backdrop-blur-xl md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid h-[76px] grid-cols-4">
          {TABS.map((t) => <Tab key={t.href} item={t} on={isOn(path, t.href) && !sheet} />)}
          <button onClick={() => setSheet((s) => !s)} className={`flex flex-col items-center justify-center gap-1 text-[13px] font-medium ${sheet || (current && !TABS.some((t) => t.href === current.href)) ? "text-brand-700" : "text-stone-500"}`}>
            <LayoutGrid className="h-7 w-7" strokeWidth={1.8} />More
          </button>
        </div>
      </nav>

      {sheet && (
        <div className="no-print fixed inset-0 z-20 bg-stone-900/30 backdrop-blur-[2px] md:hidden" onClick={() => setSheet(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 pb-24 shadow-2xl" style={{ paddingBottom: "calc(96px + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stone-200" />
            <div className="grid grid-cols-3 gap-2">
              {SHEET_ORDER.map((h) => [...PRIMARY, ...tools].find((i) => i.href === h)).filter((i): i is Item => !!i).map((l) => {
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
    <Link href={item.href} className={`flex flex-col items-center justify-center gap-1 text-[13px] font-medium ${on ? "text-brand-700" : "text-stone-500"}`}>
      <I className="h-7 w-7" strokeWidth={on ? 2.2 : 1.8} />{item.label}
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
