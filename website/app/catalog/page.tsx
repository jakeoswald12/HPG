import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Heart, Play, SlidersHorizontal } from "lucide-react";
import CatalogForms from "@/components/CatalogForms";
import Reveal from "@/components/Reveal";
import { SALE } from "@/lib/config";

export const metadata = { title: "View the catalog", description: `The ${SALE.title} catalog — browse every bull online, download the sale book, or have a printed copy mailed to you.` };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  return (
    <div className="pt-[72px]">
      <section className="relative overflow-hidden bg-bone">
        <div className="container-x grid gap-12 py-14 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-20">
          <Reveal>
            <p className="eyebrow">{SALE.title} · {SALE.dateLabel}</p>
            <h1 className="mt-4 font-display text-[44px] leading-[1.02] tracking-tight sm:text-[60px]">The catalog, three ways.</h1>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-soil">
              Flip through every bull online right now, grab the digital sale book, or have a printed copy mailed to your door.
            </p>

            <Link href="/bulls?start=1" data-track="cta_find_bulls" data-track-meta='{"where":"catalog_hub"}'
              className="group mt-9 block overflow-hidden rounded-[28px] bg-ink text-bone shadow-[0_30px_80px_-40px_rgba(28,26,22,.8)] transition duration-500 hover:-translate-y-1">
              <div className="relative h-48 sm:h-56">
                <Image src="/img/site/pw102317-7557.jpg" alt="" fill sizes="(max-width:1024px) 100vw, 50vw" className="object-cover opacity-70 transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink to-transparent" />
                <span className="absolute left-5 top-5 rounded-full bg-wheat px-3 py-1 text-[12px] font-bold text-ink">Best way to shop</span>
              </div>
              <div className="p-6 sm:p-7">
                <p className="font-display text-[28px] leading-tight">Browse the bulls online</p>
                <ul className="mt-4 grid gap-2 text-[14.5px] text-bone/75 sm:grid-cols-3">
                  <li className="flex items-center gap-2"><SlidersHorizontal size={16} className="text-wheat" /> Matched to you</li>
                  <li className="flex items-center gap-2"><Play size={16} className="text-wheat" /> Videos &amp; photos</li>
                  <li className="flex items-center gap-2"><Heart size={16} className="text-wheat" /> Save favorites</li>
                </ul>
                <span className="mt-6 inline-flex items-center gap-2 text-[15px] font-semibold text-wheat">Start browsing <ArrowRight size={18} className="transition group-hover:translate-x-1" /></span>
              </div>
            </Link>
          </Reveal>

          <Reveal delay={0.1}>
            <CatalogForms initial={kind === "mail" ? "mail" : "digital"} />
          </Reveal>
        </div>
      </section>
    </div>
  );
}
