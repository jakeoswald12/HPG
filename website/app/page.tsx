import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Heart, MapPin, SlidersHorizontal, Truck } from "lucide-react";
import Reveal from "@/components/Reveal";
import Hero from "@/components/Hero";
import BullCard from "@/components/BullCard";
import Countdown from "@/components/Countdown";
import { getCatalog } from "@/lib/catalog";
import { CONTACT, SALE, SALE_PERKS } from "@/lib/config";
import { topCalls } from "@/lib/bulls";

export const revalidate = 300;

export default async function Home() {
  const bulls = await getCatalog().catch(() => []);
  const featured = [...bulls].sort((a, b) => topCalls(b, 5).length - topCalls(a, 5).length || Number(a.lot) - Number(b.lot)).slice(0, 6);
  const angus = bulls.filter((b) => b.breed === "Angus").length;
  const sim = bulls.filter((b) => b.breed === "SimAngus").length;

  return (
    <>
      <Hero />

      {/* Sale strip */}
      <section className="relative z-10 -mt-14">
        <div className="container-x">
          <Reveal className="card grid gap-6 p-6 sm:p-8 md:grid-cols-[1.2fr_1fr_auto] md:items-center">
            <div>
              <p className="eyebrow">{SALE.title}</p>
              <p className="mt-2 font-display text-[28px] leading-tight sm:text-[34px]">{SALE.dateLabel}</p>
              <p className="mt-1 text-[15px] text-dust">{SALE.timeLabel} · {SALE.place}</p>
            </div>
            <Countdown to={SALE.date} />
            <div className="flex flex-col gap-2 sm:flex-row md:flex-col">
              <Link href="/catalog" className="btn" data-track="cta_view_catalog" data-track-meta='{"where":"home_sale_strip"}'>View the catalog <ArrowRight size={18} /></Link>
              <a href={SALE.onlineBidding.url} target="_blank" rel="noreferrer" className="btn-ghost">Bid online · {SALE.onlineBidding.name}</a>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Intro */}
      <section className="container-x grid gap-12 py-24 md:grid-cols-2 md:items-center md:py-32">
        <Reveal>
          <p className="eyebrow">We are cattlemen. Just like you.</p>
          <h2 className="mt-4 font-display text-[40px] leading-[1.05] tracking-tight sm:text-[54px]">
            Bulls raised on fescue, bluegrass and <em className="text-oxblood">limited labor.</em>
          </h2>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-soil">
            Our 425 registered cows — 75% Angus, 25% SimAngus — are managed the way commercial herds in southern Iowa are run. We select for modest birth weights while demanding breed-leading growth, and we don&apos;t compromise on the convenience traits: easy dispositions, good udders, sound feet and legs, fertility and mothering ability.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/about" className="btn-dark" data-track="home_story">Our story</Link>
            <Link href="/herd-sires" className="btn-ghost" data-track="home_sires">Herd sires</Link>
          </div>
        </Reveal>
        <Reveal delay={0.15} className="relative">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[32px]">
            <Image src="/img/site/oswald-family-bottom-of-letter.jpg" alt="The Oswald family" fill sizes="(max-width:768px) 100vw, 50vw" className="object-cover" />
          </div>
          <div className="card absolute -bottom-8 -left-4 max-w-[260px] p-5 sm:-left-10">
            <p className="font-display text-[44px] leading-none text-oxblood"><span className="text-[20px] text-dust">since</span> 1992</p>
            <p className="mt-2 text-[14px] leading-snug text-soil">on the Harken Farm headquarters — a well-known Angus place since the 1940s.</p>
          </div>
        </Reveal>
      </section>

      {/* Catalog finder teaser */}
      <section className="relative overflow-hidden bg-ink py-24 text-bone md:py-32">
        <Image src="/img/site/pw102317-7557.jpg" alt="" fill sizes="100vw" className="object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink via-ink/80 to-ink" />
        <div className="container-x relative">
          <Reveal className="max-w-3xl">
            <p className="eyebrow !text-wheat">The {SALE.number} annual offering</p>
            <h2 className="mt-4 font-display text-[40px] leading-[1.05] sm:text-[58px]">
              {bulls.length || "180+"} bulls. Tell us what matters, and we&apos;ll show you where to start.
            </h2>
            <p className="mt-6 text-[17px] leading-relaxed text-bone/75">
              Calving ease? Growth? Keeping heifers? Answer three quick questions and the catalog sorts itself around your herd — with every bull&apos;s video, photos, EPDs and Brian&apos;s notes in one place.
            </p>
          </Reveal>
          <div className="mt-12 grid gap-4 sm:grid-cols-3">
            {[
              { icon: SlidersHorizontal, t: "Set your priorities", d: "Slide what matters most. No EPD homework required." },
              { icon: Heart, t: "Heart the ones you like", d: "Build a short list. No account, no password." },
              { icon: BookOpen, t: "Bring it to the sale", d: "Print it, text it to yourself, or share it with a partner." },
            ].map((s, i) => (
              <Reveal key={s.t} delay={0.1 * i} className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur">
                <s.icon className="text-wheat" size={26} />
                <p className="mt-4 font-display text-[22px]">{s.t}</p>
                <p className="mt-1.5 text-[15px] text-bone/65">{s.d}</p>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.2} className="mt-10 flex flex-wrap items-center gap-4">
            <Link href="/bulls?start=1" className="btn" data-track="cta_find_bulls" data-track-meta='{"where":"home_finder"}'>Find my bulls <ArrowRight size={18} /></Link>
            <span className="text-[14px] text-bone/60">{angus} Angus · {sim} SimAngus</span>
          </Reveal>
        </div>
      </section>

      {/* Featured */}
      {featured.length > 0 && (
        <section className="container-x py-24 md:py-32">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">From the offering</p>
              <h2 className="mt-3 font-display text-[38px] leading-tight sm:text-[48px]">A few that turn heads</h2>
            </div>
            <Link href="/bulls" className="btn-ghost" data-track="home_all_bulls">See all {bulls.length} bulls <ArrowRight size={18} /></Link>
          </Reveal>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((b, i) => <Reveal key={b.id} delay={0.05 * i}><BullCard bull={b} source="home_featured" index={i} /></Reveal>)}
          </div>
        </section>
      )}

      {/* Why buy */}
      <section className="bg-bone py-24 md:py-32">
        <div className="container-x grid gap-14 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <p className="eyebrow">Why buy at High Point</p>
            <h2 className="mt-3 font-display text-[38px] leading-tight sm:text-[48px]">Bulls you&apos;re proud to own — and a family that stands behind them.</h2>
            <figure className="mt-10 border-l-2 border-oxblood pl-6">
              <blockquote className="font-display text-[21px] leading-snug text-soil">
                “We say to each other every year, ‘This has got to be the best set of bulls yet.’ Brian&apos;s knowledge of the Angus breed is second to none.”
              </blockquote>
              <figcaption className="mt-4 text-[14px] font-semibold text-dust">Kevin &amp; Anita Duckworth · customers since the early ’90s</figcaption>
            </figure>
          </Reveal>
          <Reveal delay={0.1} as="div">
            <ul className="grid gap-3 sm:grid-cols-2">
              {SALE_PERKS.map((p, i) => (
                <li key={p} className="flex gap-3 rounded-2xl bg-white p-4 text-[15px] leading-snug text-soil shadow-sm">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oxblood/10 text-[12px] font-bold text-oxblood">{i + 1}</span>{p}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* Visit */}
      <section className="relative overflow-hidden">
        <div className="relative h-[70vh] min-h-[460px]">
          <Image src="/img/site/barn.jpg" alt="The brick sale barn at Harken Farm" fill sizes="100vw" className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent" />
          <div className="container-x absolute inset-x-0 bottom-0 pb-14 text-white">
            <Reveal className="max-w-2xl">
              <p className="eyebrow !text-white/70">Visitors are always welcome</p>
              <h2 className="mt-3 font-display text-[40px] leading-[1.05] sm:text-[56px]">Come walk the pens with us.</h2>
              <p className="mt-4 flex items-center gap-2 text-[16px] text-white/80"><MapPin size={18} /> {CONTACT.farm.line1}, {CONTACT.farm.line2}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href={`tel:${CONTACT.brian.tel}`} className="btn">Call Brian · {CONTACT.brian.phone}</a>
                <a href={CONTACT.mapUrl} target="_blank" rel="noreferrer" className="btn-light"><Truck size={18} /> Get directions</a>
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
