"use client";
import Image from "next/image";
import { motion } from "motion/react";
import { Heart, Play, SlidersHorizontal } from "lucide-react";
import CatalogForms from "@/components/CatalogForms";
import { useFavorites } from "@/components/Providers";
import { SALE } from "@/lib/config";

/** Asks for name, email, phone and address once per device before the interactive catalog opens. */
export default function Gate({ children }: { children: React.ReactNode }) {
  const { known, setKnown } = useFavorites();
  if (known === null) return <div className="h-[70vh]" />;
  if (known) return <>{children}</>;
  return (
    <section className="relative min-h-[calc(100svh-72px)] overflow-hidden bg-ink">
      <Image src="/img/site/pw102317-7557.jpg" alt="" fill sizes="100vw" className="object-cover opacity-30" />
      <div className="absolute inset-0 bg-gradient-to-br from-ink via-ink/85 to-ink/60" />
      <div className="container-x relative grid gap-10 py-12 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:py-20">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="text-bone">
          <h1 className="font-display text-[42px] leading-[1.02] sm:text-[56px]">View the {SALE.number} annual sale catalog</h1>
          <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-bone/75">Fill out this form once to view the catalog on this device. Choose the second option if you also want a printed sale book mailed to you.</p>
          <ul className="mt-8 grid gap-3 text-[15px] text-bone/85">
            <li className="flex items-center gap-3"><SlidersHorizontal size={18} className="text-wheat" /> Sort the bulls by the traits you care about</li>
            <li className="flex items-center gap-3"><Play size={18} className="text-wheat" /> Photos, videos, EPDs and Brian&apos;s notes for every bull</li>
            <li className="flex items-center gap-3"><Heart size={18} className="text-wheat" /> Save favorites and print or share your list</li>
          </ul>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.1 }}>
          <CatalogForms gate onDone={(first) => setKnown(first)} />
        </motion.div>
      </div>
    </section>
  );
}
