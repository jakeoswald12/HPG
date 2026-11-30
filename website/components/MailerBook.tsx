"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Loader2, Mail } from "lucide-react";
import { useFavorites } from "@/components/Providers";
import { track, visitorId } from "@/lib/track";
import { SALE } from "@/lib/config";

/** Landing page for the "mail me a sale book" QR code on the save-the-date card. One tap, no typing. */
export default function MailerBook({ code, first, already }: { code: string; first: string | null; already: boolean }) {
  const { setKnown } = useFavorites();
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">(already ? "done" : "idle");
  useEffect(() => { track("mailer_book_open", { meta: { code } }); }, [code]);
  async function go() {
    setState("busy");
    const r = await fetch("/api/mailer-book", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, v: visitorId() }) }).then((r) => r.json()).catch(() => ({ ok: false }));
    if (r.ok) { setState("done"); setKnown(first); } else setState("error");
  }
  return (
    <section className="relative flex min-h-[100svh] items-center overflow-hidden bg-ink pt-[72px] text-bone">
      <Image src="/img/site/pw102317-7482.jpg" alt="" fill priority sizes="100vw" className="object-cover opacity-35" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-ink/40" />
      <div className="container-x relative max-w-2xl py-16 text-center">
        <p className="eyebrow !text-wheat">{SALE.title} · {SALE.dateLabel}</p>
        <h1 className="mt-4 font-display text-[44px] leading-[1.02] sm:text-[60px]">{first ? `Thanks, ${first}.` : "Thanks for scanning."}</h1>
        {state === "done" ? (
          <>
            <div className="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-full bg-sage text-white"><Check size={30} /></div>
            <p className="mt-5 text-[18px] text-bone/85">Your printed sale book will go out to the address on your card as soon as it&apos;s off the press.</p>
          </>
        ) : (
          <>
            <p className="mt-5 text-[18px] text-bone/80">Tap below and we&apos;ll mail this year&apos;s sale book to the address on your card. Nothing to fill out.</p>
            <button onClick={go} disabled={state === "busy"} className="btn mt-8 !min-h-14 !px-8 !text-[17px]">
              {state === "busy" ? <Loader2 className="animate-spin" /> : <Mail />} Mail me the sale book
            </button>
            {state === "error" && <p className="mt-4 text-[15px] text-wheat">That code didn&apos;t work. <Link href="/catalog?kind=mail" className="underline">Request one here</Link> instead.</p>}
          </>
        )}
        <div className="mt-12 border-t border-white/10 pt-8">
          <p className="text-[15px] text-bone/70">Don&apos;t want to wait for the mail?</p>
          <Link href={`/bulls?hp=${code}&utm_source=mailer&utm_medium=qr`} className="btn-light mt-4">Browse every bull online now <ArrowRight size={18} /></Link>
        </div>
      </div>
    </section>
  );
}
