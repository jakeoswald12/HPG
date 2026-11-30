"use client";
import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { SALE } from "@/lib/config";

export default function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.08, 1.18]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const words = ["Bulls", "built", "for", "the", "way", "you", "ranch."];

  return (
    <section ref={ref} className="grain relative h-[100svh] min-h-[640px] overflow-hidden bg-ink">
      <motion.div style={{ y, scale }} className="absolute inset-0">
        <Image src="/img/site/pw102317-7482.jpg" alt="Black Angus cows on an Iowa pasture at High Point Genetics" fill priority sizes="100vw" className="object-cover object-[50%_60%]" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/20 to-ink/80" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink/60 via-transparent to-transparent" />
      <motion.div style={{ opacity: fade }} className="container-x relative flex h-full flex-col justify-end pb-32 text-white sm:pb-36">
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.1 }} className="eyebrow !text-white/75">
          Angus &amp; SimAngus seedstock · Osceola, Iowa
        </motion.p>
        <h1 className="mt-5 max-w-4xl font-display text-[52px] leading-[0.98] tracking-tight sm:text-[84px] lg:text-[104px]">
          {words.map((w, i) => (
            <motion.span key={i} className="mr-[0.22em] inline-block" initial={{ opacity: 0, y: "0.5em", filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.9, delay: 0.25 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}>
              {i === words.length - 1 ? <em className="text-wheat">{w}</em> : w}
            </motion.span>
          ))}
        </h1>
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.9 }} className="mt-6 max-w-xl text-[18px] leading-relaxed text-white/80">
          Modest birth weights, breed-leading growth and dispositions you&apos;ll appreciate on a cold morning. {SALE.bulls} on {SALE.dateLabel.replace(/^\w+, /, "")}.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 1.05 }} className="mt-9 flex flex-wrap gap-3">
          <Link href="/catalog" className="btn !min-h-14 !px-8 !text-[16px]" data-track="cta_view_catalog" data-track-meta='{"where":"hero"}'>View the catalog <ArrowRight size={19} /></Link>
          <Link href="/bulls?start=1" className="btn-light !min-h-14 !px-8 !text-[16px]" data-track="cta_find_bulls" data-track-meta='{"where":"hero"}'>Find bulls for my herd</Link>
        </motion.div>
      </motion.div>
      <motion.div style={{ opacity: fade }} className="absolute bottom-24 right-8 hidden text-white/60 sm:block" animate={{ y: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}>
        <ChevronDown />
      </motion.div>
    </section>
  );
}
