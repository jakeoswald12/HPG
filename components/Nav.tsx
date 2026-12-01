"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { useMe } from "@/lib/hooks";
import { refreshHerd } from "@/lib/animals";
import { refreshPeople } from "@/lib/people";
import { preloadAll } from "@/lib/preload";
import {
  BarChart3, BookOpen, Dna, FileText, Gavel, HandCoins, Handshake, History, LayoutGrid, Lightbulb, Mic,
  ListOrdered, Map as MapIcon, PenLine, Settings, Users, Weight, type LucideIcon,
} from "lucide-react";
import EarTag from "@/components/icons/EarTag";
import Sperm from "@/components/icons/Sperm";

type Item = { href: string; label: string; icon: LucideIcon; hint?: string };

// Main pages, then tools. The phone's bottom bar shows TABS; everything else is under More.
const PRIMARY: Item[] = [
  { href: "/", label: "Voice", icon: Mic, hint: "Ask questions or make changes by voice or text" },
  { href: "/people", label: "People", icon: Users, hint: "Customers and prospects" },
  { href: "/herd", label: "Herd", icon: EarTag, hint: "Every animal, EPDs and pedigree" },
  { href: "/pasture", label: "Farms", icon: MapIcon, hint: "Farms, pastures and who's on them" },
  { href: "/sale", label: "Sale Day", icon: Gavel, hint: "Check-in, clerking, invoices, private treaty" },
  { href: "/history", label: "Sales History", icon: History, hint: "Every lot, buyer and price" },
  { href: "/descriptions", label: "Descriptions", icon: PenLine, hint: "Sale book write-ups" },
  { href: "/catalogs", label: "Sale Books", icon: BookOpen, hint: "Flip through past sale catalogs" },
];
const MORE: Item[] = [
  { href: "/breeding", label: "Breeding", icon: Sperm as LucideIcon, hint: "Breeding book: AI, bulls out, preg checks, due dates, AAA upload" },
  { href: "/calving", label: "Calving & Weaning", icon: Weight, hint: "Calving book, weaning weights, sire checks, AAA upload" },
  { href: "/analytics", label: "Genetics", icon: Dna, hint: "Report card, sire lines, price drivers, matings, herd trends" },
  { href: "/reports", label: "Reports", icon: FileText, hint: "Balances due, buyer lists" },
  { href: "/credits", label: "Credits", icon: HandCoins, hint: "Credits owed to customers" },
  { href: "/insights", label: "Insights", icon: Lightbulb, hint: "Research reports on sales and the herd" },
  { href: "/web-activity", label: "Analytics", icon: BarChart3, hint: "Website visitors, catalog requests and bull interest" },
  { href: "/admin", label: "Admin", icon: Settings, hint: "Access and sale settings" },
];
const TABS: Item[] = [
  { href: "/", label: "Voice", icon: Mic },
  { href: "/people", label: "People", icon: Users },
  { href: "/herd", label: "Herd", icon: EarTag },
];
// Phone "More" panel, three across: Farms, Breeding, Calving & Weaning / Genetics, Sale Books, Reports / Sales History, Credits, Insights / …
const SHEET_ORDER = ["/pasture", "/breeding", "/calving", "/analytics", "/catalogs", "/reports", "/history", "/credits", "/insights", "/web-activity", "/descriptions", "/sale-order", "/sale", "/admin"];
const ORDER: Item = { href: "/sale-order", label: "Sale Order", icon: ListOrdered, hint: "Lot numbers for the next sale" };
const ALL = [...PRIMARY, ...MORE, ORDER, { href: "/private-treaty", label: "Private Treaty", icon: Handshake }];

// Desktop sidebar: grouped sections at the top, Admin on its own at the bottom.
const byHref = (h: string) => ALL.find((i) => i.href === h)!;
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Main", items: ["/", "/people", "/herd", "/pasture"].map(byHref) },
  { title: "Tools", items: ["/breeding", "/calving", "/analytics", "/reports", "/insights", "/web-activity"].map(byHref) },
  { title: "Sale", items: ["/history", "/descriptions", "/sale-order", "/catalogs", "/credits", "/sale"].map(byHref) },
];
const ADMIN = byHref("/admin");

const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export default function Nav() {
  const path = usePathname();
  const [sheet, setSheet] = useState(false);

  const me = useMe();
  const tools = MORE.filter((i) => i.href !== "/admin" || (me?.staff && !me.hideAdmin));

  // Load the herd, the people list and the other tabs' data quietly in the background so every tab opens instantly.
  useEffect(() => {
    if (!me?.staff) return;
    const go = () => { refreshHerd(); refreshPeople(); preloadAll(); };
    const w = window as unknown as { requestIdleCallback?: (f: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(go); else setTimeout(go, 1500);
  }, [me?.staff]);

  useEffect(() => { setSheet(false); }, [path]);

  const bare = path.startsWith("/login") || path.startsWith("/display") || path.includes("/print");
  useEffect(() => { document.documentElement.dataset.nav = bare ? "off" : "on"; }, [bare]);
  const showAdmin = !!me?.staff && !me.hideAdmin;

  if (bare) return null;
  const current = ALL.find((i) => isOn(path, i.href)) ?? (path.startsWith("/animals") ? ALL.find((i) => i.href === "/herd") : undefined);
  const title = path.startsWith("/sale/") ? (path.includes("/checkin") ? "Check-in" : path.includes("/clerk") ? "Clerk" : path.includes("/invoices") ? "Invoices" : "Sale Day")
    : path.startsWith("/herd/import") ? "Load herd data" : path === "/descriptions" ? "Bull descriptions" : path === "/visitors" ? "Website visitors" : current?.label ?? "";

  return (
    <>
      {/* Desktop: a slim left rail — icon with a small label under it */}
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-[84px] flex-col border-r border-stone-200/70 bg-white md:flex">
        <Link href="/" className="flex h-[72px] shrink-0 items-center justify-center pb-1" aria-label="High Point Genetics">
          <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-[11px] shadow-sm" />
        </Link>
        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pb-3">
          {/* Items are spaced by flexible gaps that share the sidebar's height equally (so the menu fills it top to
              bottom), each capped at 14px. On tall screens the leftover space collects above Admin instead. */}
          {GROUPS.map((g, gi) => (
            <Fragment key={g.title}>
              {gi > 0 && <><Gap /><Divider /></>}
              {g.items.map((l, i) => <Fragment key={l.href}>{(gi > 0 || i > 0) && <Gap />}<SideRow item={l} on={isOn(path, l.href)} /></Fragment>)}
            </Fragment>
          ))}
          {showAdmin && <><Gap fill /><Divider /><Gap /><SideRow item={ADMIN} on={isOn(path, ADMIN.href)} /></>}
        </nav>
      </aside>

      <header className="no-print sticky top-0 z-30 border-b md:hidden border-stone-200/70 bg-white/85 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <Link href="/" className="shrink-0" aria-label="High Point Genetics">
            <img src="/icon-192.png" alt="" className="h-9 w-9 rounded-[10px] shadow-sm" />
          </Link>
          <span className="truncate text-xl font-bold tracking-tight text-stone-900">{title}</span>
        </div>
      </header>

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
              {SHEET_ORDER.map((h) => [...PRIMARY, ...tools, ORDER].find((i) => i.href === h)).filter((i): i is Item => !!i).map((l) => {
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

const Gap = ({ fill }: { fill?: boolean }) => <div aria-hidden className={`min-h-0.5 flex-1 basis-0 ${fill ? "" : "max-h-3.5"}`} />;
const Divider = () => <div aria-hidden className="mx-1 h-[1.5px] shrink-0 bg-stone-300" />;

function SideRow({ item, on }: { item: Item; on: boolean }) {
  const I = item.icon;
  return (
    <Link href={item.href} title={item.hint} className={`flex flex-col items-center gap-1 rounded-lg px-0.5 py-[5px] text-center transition ${on ? "bg-sel text-white shadow-sm" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"}`}>
      <I className="h-[18px] w-[18px]" strokeWidth={on ? 2.2 : 1.9} />
      <span className={`line-clamp-2 w-full text-[10px] font-medium leading-[1.15] tracking-tight [overflow-wrap:normal] [word-break:keep-all]`}>{item.label}</span>
    </Link>
  );
}
