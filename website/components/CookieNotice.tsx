"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

export default function CookieNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => { try { if (!localStorage.getItem("hp_cookie_ok")) setTimeout(() => setShow(true), 2500); } catch { /* */ } }, []);
  const ok = () => { try { localStorage.setItem("hp_cookie_ok", "1"); } catch { /* */ } setShow(false); };
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
          className="no-print fixed bottom-4 left-4 right-4 z-[55] mx-auto max-w-xl rounded-2xl bg-ink p-4 text-[13.5px] text-bone shadow-2xl sm:left-6 sm:right-auto sm:mx-0">
          <div className="flex items-center gap-4">
            <p className="flex-1 leading-snug text-bone/85">This site uses cookies to save your favorites and to see which pages and bulls are viewed. We don&apos;t use advertising trackers. <Link href="/privacy" className="underline">Privacy</Link></p>
            <button onClick={ok} className="shrink-0 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-ink">OK</button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
