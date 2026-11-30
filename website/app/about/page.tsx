import Image from "next/image";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import Reveal from "@/components/Reveal";

export const metadata = { title: "Our story", description: "The Oswald family and High Point Genetics — Angus cattle on the historic Harken Farm in Osceola, Iowa since 1992." };

const TIMELINE = [
  { year: "Over the years", title: "Harken Farms", text: "In 1992, the Harken Farm Headquarters Ranch was purchased by Dan and Dianne Oswald. Harken Farms was a well-known Angus operation in the 1940s and 1950s. The brick sale pavilion constructed by Dr Harken in the 1940s serves as our bull sale facility today.", img: "/img/site/bw_sale.jpg" },
  { year: "Our start", title: "A friendship with Dick Bell", text: "While our family has been in the bull business throughout Brian\u2019s life time, it was through a friendship with the late Dick Bell that Brian\u2019s passion for Angus cattle originated. Dick was the President of the American Angus Association in 1976 and 1977.", img: "/img/site/bw_jc_penney.jpg" },
  { year: "Today", title: "425 registered females", text: "The High Point Genetics cowherd consists of 425 registered females of which 75% are Angus and 25% are SimAngus.", img: "/img/site/pw102317-7557.jpg" },
];

export default function About() {
  return (
    <>
      <PageHero eyebrow="Our story" title={<>We are cattlemen.<br /><em className="text-wheat">Just like you.</em></>} image="/img/site/oswald-family-bottom-of-letter.jpg" pos="50% 35%"
        intro="The High Point Genetics cowherd consists of 425 registered females of which 75% are Angus and 25% are SimAngus. The cowherd is managed under conditions that mirror commercial operations in our area with cows run primarily on fescue and bluegrass pastures and limited labor resources. Since our beginning nearly 30 years ago, Brian has maintained full time employment off the farm." />

      <section className="container-x grid gap-14 py-24 md:grid-cols-[1fr_1.2fr] md:py-32">
        <Reveal>
          <p className="eyebrow">We are cattlemen. Just like you.</p>
          <h2 className="mt-3 font-display text-[38px] leading-tight sm:text-[48px]">About us</h2>
        </Reveal>
        <Reveal delay={0.1} className="space-y-5 text-[17px] leading-relaxed text-soil">
          <p>High Point Genetics has selected for modest birth weights while at the same time demanding breed leading growth and performance. While we do not breed for the show ring, it is very important to us that our cattle have eye appeal and look the part. With labor resources being limited over the years, the convenience traits such as easy-going dispositions, excellent udders, feet and legs, as well as mothering ability and fertility have been paramount. We are believers in genomics and EPDs and are proud of the fact that the majority of our herd bulls that have roamed our pastures are nationally known and have been leased to major AI studs.</p>
          <div className="flex gap-3 pt-2"><Link href="/herd-sires" className="btn-dark">Meet the herd sires</Link><Link href="/bulls" className="btn-ghost">See this year&apos;s bulls</Link></div>
        </Reveal>
      </section>

      <section className="bg-bone py-24 md:py-32">
        <div className="container-x">
          <Reveal><p className="eyebrow">Our story</p><h2 className="mt-3 font-display text-[38px] sm:text-[48px]">The Oswalds &amp; Harken Farm</h2></Reveal>
          <ol className="relative mt-14 space-y-16 before:absolute before:bottom-0 before:left-[19px] before:top-0 before:w-px before:bg-ink/15 md:before:left-1/2">
            {TIMELINE.map((t, i) => (
              <Reveal as="li" key={t.year} className={`relative grid gap-6 pl-14 md:grid-cols-2 md:gap-16 md:pl-0 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}>
                <span className="absolute left-0 top-1 flex h-10 w-10 items-center justify-center rounded-full bg-oxblood text-[11px] font-bold text-white ring-8 ring-bone md:left-1/2 md:-translate-x-1/2">{i + 1}</span>
                <div className={`${i % 2 ? "md:pl-14" : "md:pr-14 md:text-right"}`}>
                  <p className="font-display text-[44px] leading-none text-oxblood/90">{t.year}</p>
                  <p className="mt-3 text-[22px] font-bold">{t.title}</p>
                  <p className="mt-2 text-[16px] leading-relaxed text-soil">{t.text}</p>
                </div>
                <div className={`${i % 2 ? "md:pr-14" : "md:pl-14"}`}>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-3xl"><Image src={t.img} alt={t.title} fill sizes="(max-width:768px) 100vw, 40vw" className="object-cover grayscale-[30%]" /></div>
                </div>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-x py-24 md:py-32">
        <Reveal className="mx-auto max-w-4xl">
          <p className="eyebrow text-center">See the operation</p>
          <h2 className="mt-3 text-center font-display text-[38px] sm:text-[48px]">Take a look around</h2>
          <div className="relative mt-10 aspect-video overflow-hidden rounded-[28px] bg-ink">
            <iframe src="https://player.vimeo.com/video/251726295?title=0&byline=0&portrait=0&color=7a1f16" className="absolute inset-0 h-full w-full" allow="fullscreen; picture-in-picture" allowFullScreen title="High Point Genetics" loading="lazy" />
          </div>
        </Reveal>
      </section>
    </>
  );
}
