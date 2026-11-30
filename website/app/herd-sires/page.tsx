import Image from "next/image";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import Reveal from "@/components/Reveal";
import { getCatalog } from "@/lib/catalog";
import { titleCase } from "@/lib/bulls";

export const revalidate = 3600;
export const metadata = { title: "Herd sires", description: "The AI sires and herd bulls behind High Point Genetics." };

const SIRES: { name: string; img: string; breed?: string }[] = [
  { name: "Connealy High Point", img: "" },
  { name: "Kraye Big Country 0179", img: "kraye_big_country_0179-_breeder_link_logo.jpg" },
  { name: "Sitz Galactic 723G", img: "sitz_galactic_723g-_breeder_link_logo.jpg" },
  { name: "High Point Signal", img: "signal.jpg" },
  { name: "Baldridge SR Goalkeeper", img: "baldridge_sr_goalkeeper.jpg" },
  { name: "Deer Valley Growth Fund", img: "deer_valley_growth_fund.jpg" },
  { name: "BUBS Southern Charm AA31", img: "bubs_southern_charm.jpg" },
  { name: "Wilks Regiment 9035", img: "wilks_regiment_9035.jpg" },
  { name: "MGR Treasure 5017", img: "mgr_treasure.jpg" },
  { name: "LBRS Genesis G69", img: "lbrs_genesis_g69.jpg", breed: "SimAngus" },
  { name: "Hook's Eagle 6E", img: "hooks_eagle.jpg", breed: "Simmental" },
  { name: "TJ Main Event 503B", img: "tj_main_event.jpg", breed: "SimAngus" },
  { name: "SAV Quarterback 7933", img: "sav_quarterback.jpg" },
  { name: "CCR 707 Cowboy", img: "ccr707cowboy.jpg" },
  { name: "Sitz Dollar Up 489Z", img: "sitz-dollar-up-489z_cob.jpg" },
  { name: "Vin-Mar Johnny Cash 3513", img: "vin-mar-johnny-cash-3513_genex.jpg" },
  { name: "GAR Ashland", img: "gar_ashland.jpg" },
  { name: "TC Touchdown 772", img: "tctouchdown772.jpg" },
  { name: "VAR Demand 6149", img: "var6149.jpg" },
  { name: "Bar R Jet Black 5063", img: "bar_r_jet_black.jpg" },
  { name: "TC Cut Above 426", img: "tc-cut-above-426.jpg" },
];

export default async function HerdSires() {
  const bulls = await getCatalog().catch(() => []);
  const sons = new Map<string, number>();
  bulls.forEach((b) => { const s = titleCase(b.sire); sons.set(s, (sons.get(s) ?? 0) + 1); });
  const inSale = [...sons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const photoOf = (s: string) => SIRES.find((x) => key(x.name).startsWith(key(s)) || key(s).startsWith(key(x.name)))?.img;

  return (
    <>
      <PageHero eyebrow="Herd sires" title={<>The bulls behind<br /><em className="text-wheat">the bulls.</em></>} image="/img/site/touchdownforcover.jpg" pos="50% 40%"
        intro="Most of the herd bulls that have roamed our pastures are nationally known and have been leased to major AI studs." />
      <section className="container-x py-20">
        <Reveal><p className="eyebrow">In this year&apos;s offering</p><h2 className="mt-3 font-display text-[36px] sm:text-[46px]">Sires with sons selling</h2></Reveal>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {inSale.map(([s, n], i) => (
            <Reveal key={s} delay={i * 0.03}>
              <Link href={`/bulls?sire=${encodeURIComponent(s)}`} className="card flex items-center gap-4 p-3 pr-5 transition hover:-translate-y-0.5" data-track="sire_sons" data-track-meta={JSON.stringify({ sire: s })}>
                <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-2xl bg-hide">{photoOf(s) && <Image src={`/img/site/${photoOf(s)}`} alt={s} fill sizes="96px" className="object-cover" />}</div>
                <div className="min-w-0 flex-1"><p className="truncate font-bold">{s}</p><p className="text-[13px] text-dust">{n} son{n > 1 ? "s" : ""} selling</p></div>
                <span className="text-[13px] font-semibold text-oxblood">View →</span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="bg-bone py-20">
        <div className="container-x">
          <Reveal><p className="eyebrow">Proven at High Point</p><h2 className="mt-3 font-display text-[36px] sm:text-[46px]">Herd sires, past and present</h2></Reveal>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {SIRES.filter((s) => s.img).map((s, i) => (
              <Reveal key={s.name} delay={(i % 3) * 0.05}>
                <figure className="group overflow-hidden rounded-3xl bg-white shadow-sm">
                  <div className="relative aspect-[4/3] overflow-hidden"><Image src={`/img/site/${s.img}`} alt={s.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover transition duration-700 group-hover:scale-105" /></div>
                  <figcaption className="flex items-center justify-between p-5"><span className="font-display text-[21px]">{s.name}</span><span className="text-[12px] font-semibold text-dust">{s.breed ?? "Angus"}</span></figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
