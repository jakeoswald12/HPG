import Image from "next/image";
import Reveal from "@/components/Reveal";

export default function PageHero({ eyebrow, title, intro, image, pos = "50% 50%" }: { eyebrow?: string; title: React.ReactNode; intro?: string; image: string; pos?: string }) {
  return (
    <section className="grain relative flex min-h-[78svh] items-end overflow-hidden bg-ink text-white">
      <Image src={image} alt="" fill priority sizes="100vw" className="object-cover" style={{ objectPosition: pos }} />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/30" />
      <div className="container-x relative pb-16 pt-40">
        <Reveal className="max-w-3xl">
          {eyebrow && <p className="eyebrow mb-4 !text-white/70">{eyebrow}</p>}
          <h1 className="font-display text-[48px] leading-[1] tracking-tight sm:text-[76px]">{title}</h1>
          {intro && <p className="mt-6 max-w-2xl text-[18px] leading-relaxed text-white/80">{intro}</p>}
        </Reveal>
      </div>
    </section>
  );
}
