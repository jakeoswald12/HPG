import Link from "next/link";
import Logo from "@/components/Logo";
import { CONTACT, SALE } from "@/lib/config";

export default function Footer() {
  return (
    <footer className="no-print relative overflow-hidden bg-ink text-bone">
      <div className="container-x grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-bone/70">
            Registered Angus and SimAngus seedstock from Osceola, Iowa — raised the way our customers raise theirs. Visitors are always welcome.
          </p>
          <Link href="/catalog" className="btn mt-7" data-track="cta_view_catalog" data-track-meta='{"where":"footer"}'>View the catalog</Link>
        </div>
        <div>
          <p className="eyebrow !text-bone/50">The sale</p>
          <ul className="mt-4 space-y-2.5 text-[15px] text-bone/85">
            <li>{SALE.title}</li>
            <li>{SALE.dateLabel}</li>
            <li><Link className="hover:text-white" href="/bulls">Browse the bulls</Link></li>
            <li><Link className="hover:text-white" href="/favorites">My favorites</Link></li>
            <li><a className="hover:text-white" href={SALE.onlineBidding.url} target="_blank" rel="noreferrer">Bid online with {SALE.onlineBidding.name}</a></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow !text-bone/50">Call or write</p>
          <ul className="mt-4 space-y-2.5 text-[15px] text-bone/85">
            <li><a href={`tel:${CONTACT.brian.tel}`} className="hover:text-white">Brian · {CONTACT.brian.phone}</a></li>
            <li><a href={`tel:${CONTACT.mindy.tel}`} className="hover:text-white">Mindy · {CONTACT.mindy.phone}</a></li>
            <li><a href={`mailto:${CONTACT.email}`} className="hover:text-white">{CONTACT.email}</a></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow !text-bone/50">Visit the ranch</p>
          <address className="mt-4 text-[15px] not-italic leading-relaxed text-bone/85">
            <a href={CONTACT.mapUrl} target="_blank" rel="noreferrer" className="hover:text-white">{CONTACT.farm.line1}<br />{CONTACT.farm.line2}</a>
          </address>
          <p className="mt-4 text-[13px] text-bone/50">Mail: {CONTACT.mailing.line1}, {CONTACT.mailing.line2}</p>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-2 py-6 text-[12.5px] text-bone/45 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} High Point Genetics · Osceola, Iowa</span>
          <span className="flex gap-5"><Link href="/privacy" className="hover:text-bone/80">Privacy</Link><span>Photography by Paige Wallace Arnold</span></span>
        </div>
      </div>
    </footer>
  );
}
