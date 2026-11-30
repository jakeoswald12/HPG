import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, Laptop, MapPin } from "lucide-react";
import PageHero from "@/components/PageHero";
import Reveal from "@/components/Reveal";
import { CONTACT, SALE, SALE_PERKS } from "@/lib/config";

export const metadata = { title: "Sale day", description: `${SALE.title} — ${SALE.dateLabel} at the ranch in Osceola, Iowa. Bid in person or online.` };

export default function BullSale() {
  return (
    <>
      <PageHero eyebrow={SALE.title} title={<>{SALE.dateLabel.split(", ").slice(1).join(", ")}<br /><em className="text-wheat">at the ranch.</em></>} image="/img/site/pw012019-73.jpg"
        intro="We'd be honored to have you come look through the offering and talk through your needs in person. We raise bulls that move your calf crop forward — and that you're proud to own." />
      <section className="container-x -mt-10 relative z-10 grid gap-4 md:grid-cols-3">
        {[
          { icon: CalendarDays, t: SALE.dateLabel, d: `${SALE.timeLabel}. Bulls on display all morning.` },
          { icon: MapPin, t: CONTACT.farm.line1, d: CONTACT.farm.line2, href: CONTACT.mapUrl },
          { icon: Laptop, t: `Bid online with ${SALE.onlineBidding.name}`, d: "Can't make it? Watch and bid live.", href: SALE.onlineBidding.url },
        ].map((c, i) => (
          <Reveal key={c.t} delay={i * 0.06}>
            <a href={c.href} target={c.href ? "_blank" : undefined} rel="noreferrer" className="card flex h-full gap-4 p-6 transition hover:-translate-y-0.5">
              <c.icon className="shrink-0 text-oxblood" /><div><p className="font-bold">{c.t}</p><p className="mt-1 text-[14px] text-dust">{c.d}</p></div>
            </a>
          </Reveal>
        ))}
      </section>
      <section className="container-x grid gap-14 py-24 lg:grid-cols-2">
        <Reveal>
          <p className="eyebrow">The fine print, in plain words</p>
          <h2 className="mt-3 font-display text-[38px] leading-tight sm:text-[48px]">What comes with every High Point bull</h2>
          <ul className="mt-8 space-y-3">
            {SALE_PERKS.map((p) => <li key={p} className="flex gap-3 text-[16px] text-soil"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-oxblood" />{p}</li>)}
          </ul>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/catalog" className="btn" data-track="cta_view_catalog" data-track-meta='{"where":"sale_page"}'>View the catalog <ArrowRight size={18} /></Link>
            <Link href="/bulls?start=1" className="btn-ghost">Find bulls for my herd</Link>
          </div>
        </Reveal>
        <Reveal delay={0.1} className="grid grid-cols-2 gap-3">
          {["sale-day-2.jpg", "pw012019-60.jpg", "img_8211.jpg", "pw012019-56.jpg"].map((f, i) => (
            <div key={f} className={`relative overflow-hidden rounded-3xl ${i === 0 ? "col-span-2 aspect-[16/9]" : "aspect-square"}`}><Image src={`/img/site/${f}`} alt="Sale day at High Point Genetics" fill sizes="(max-width:1024px) 50vw, 25vw" className="object-cover" /></div>
          ))}
        </Reveal>
      </section>
      <section className="bg-ink py-24 text-bone">
        <div className="container-x">
          <Reveal className="mx-auto max-w-4xl">
            <p className="eyebrow !text-wheat text-center">Sale preview</p>
            <h2 className="mt-3 text-center font-display text-[38px] sm:text-[48px]">See the bulls move</h2>
            <div className="relative mt-10 aspect-video overflow-hidden rounded-[28px]">
              <iframe src="https://player.vimeo.com/video/502391438?title=0&byline=0&portrait=0&color=7a1f16" className="absolute inset-0 h-full w-full" allow="fullscreen; picture-in-picture" allowFullScreen loading="lazy" title="Bull sale preview" />
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
