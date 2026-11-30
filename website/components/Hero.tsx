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

  return (
    <section ref={ref} className="grain relative h-[100svh] min-h-[640px] overflow-hidden bg-ink">
      <motion.div style={{ y, scale }} className="absolute inset-0">
        <Image src="/img/site/pw102317-7482.jpg" alt="Black Angus cows on an Iowa pasture at High Point Genetics" fill priority sizes="100vw" className="object-cover object-[50%_60%]" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/20 to-ink/80" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink/60 via-transparent to-transparent" />
      <motion.div style={{ opacity: fade }} className="container-x relative flex h-full flex-col justify-end pb-32 text-white sm:pb-36">
        <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-4xl font-display text-[52px] leading-[0.98] tracking-tight sm:text-[84px] lg:text-[100px]">
          {SALE.title}
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.5 }} className="mt-5 font-display text-[24px] text-wheat sm:text-[30px]">
          {SALE.dateLabel} · {SALE.timeLabel}
        </motion.p>
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.7 }} className="mt-4 max-w-xl text-[18px] leading-relaxed text-white/85">
          {SALE.bulls} at the ranch in Osceola, Iowa.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 1.05 }} className="mt-9 flex flex-wrap gap-3">
          <Link href="/catalog" className="btn !min-h-14 !px-8 !text-[16px]" data-track="cta_view_catalog" data-track-meta='{"where":"hero"}'>View the catalog <ArrowRight size={19} /></Link>
          <Link href="/bulls?start=1" className="btn-light !min-h-14 !px-8 !text-[16px]" data-track="cta_find_bulls" data-track-meta='{"where":"hero"}'>Browse the bulls</Link>
        </motion.div>
      </motion.div>
      <motion.div style={{ opacity: fade }} className="absolute bottom-24 right-8 hidden text-white/60 sm:block" animate={{ y: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}>
        <ChevronDown />
      </motion.div>
    </section>
  );
}
