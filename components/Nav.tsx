"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

const links = [
  { href: "/", label: "Home" },
  { href: "/sale", label: "Sale day" },
  { href: "/people", label: "People" },
  { href: "/history", label: "Sales history" },
  { href: "/herd", label: "Herd" },
  { href: "/analytics", label: "Analytics" },
  { href: "/descriptions", label: "Descriptions" },
  { href: "/genetics", label: "Genetics" },
  { href: "/private-treaty", label: "Private treaty" },
  { href: "/credits", label: "Credits" },
  { href: "/reports", label: "Reports" },
  { href: "/brian", label: "Ask" },
  { href: "/admin", label: "Admin" },
];

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  if (path.startsWith("/login") || path.startsWith("/display") || path.includes("/print")) return null;
  return (
    <header className="no-print sticky top-0 z-20 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-2">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <img src="/logo.png" alt="" className="h-8 w-auto" />
          <span className="hidden sm:inline">High Point Genetics</span>
        </Link>
        <nav className="flex flex-1 gap-1 overflow-x-auto text-sm">
          {links.map((l) => {
            const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 ${on ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100"}`}>
                {l.label}
              </Link>
            );
          })}
        </nav>
        <button className="text-sm text-neutral-500 hover:text-neutral-900"
          onClick={async () => { await supabase().auth.signOut(); router.push("/login"); }}>
          Sign out
        </button>
      </div>
    </header>
  );
}
