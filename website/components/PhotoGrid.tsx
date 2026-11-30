"use client";
import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { track } from "@/lib/track";

export default function PhotoGrid({ photos }: { photos: { src: string; alt: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const go = (d: number) => setOpen((i) => (i === null ? null : (i + d + photos.length) % photos.length));
  return (
    <>
      <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
        {photos.map((p, i) => (
          <motion.button key={p.src} onClick={() => { setOpen(i); track("click", { title: "photo_open", meta: { src: p.src } }); }}
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.6, delay: (i % 3) * 0.05 }}
            className="group relative mb-4 block w-full overflow-hidden rounded-3xl">
            <Image src={p.src} alt={p.alt} width={900} height={640} sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 33vw" className="h-auto w-full transition duration-700 group-hover:scale-[1.03]" />
          </motion.button>
        ))}
      </div>
      <AnimatePresence>
        {open !== null && (
          <motion.div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/95 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            <button className="absolute right-4 top-4 p-3 text-white" aria-label="Close"><X /></button>
            <button onClick={(e) => { e.stopPropagation(); go(-1); }} className="absolute left-3 p-3 text-white" aria-label="Previous"><ChevronLeft size={32} /></button>
            <motion.div key={open} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="relative h-[80vh] w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
              <Image src={photos[open].src} alt={photos[open].alt} fill sizes="100vw" className="object-contain" />
            </motion.div>
            <button onClick={(e) => { e.stopPropagation(); go(1); }} className="absolute right-3 p-3 text-white" aria-label="Next"><ChevronRight size={32} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
