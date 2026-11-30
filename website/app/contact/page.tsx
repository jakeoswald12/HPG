import Image from "next/image";
import Link from "next/link";
import { BookOpen, Mail, MapPin, Phone } from "lucide-react";
import ContactForm from "@/components/ContactForm";
import Reveal from "@/components/Reveal";
import { CONTACT } from "@/lib/config";

export const metadata = { title: "Contact", description: "Call, write or stop by High Point Genetics in Osceola, Iowa. Visitors are always welcome." };

export default function Contact() {
  return (
    <div className="pt-[72px]">
      <section className="container-x grid gap-12 py-14 lg:grid-cols-[1fr_1.1fr] lg:py-20">
        <Reveal>
          <p className="eyebrow">Get in touch</p>
          <h1 className="mt-4 font-display text-[46px] leading-[1.02] sm:text-[62px]">Pick up the phone. <em className="text-oxblood">We like that.</em></h1>
          <p className="mt-5 max-w-md text-[17px] text-soil">Questions about a bull, delivery, or the sale? Call or text anytime, or send a note below. Visitors are always welcome.</p>
          <div className="mt-8 grid gap-3">
            {[CONTACT.brian, CONTACT.mindy].map((p) => (
              <a key={p.name} href={`tel:${p.tel}`} className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5"><Phone className="text-oxblood" /><div><p className="font-bold">{p.name}</p><p className="text-dust">{p.phone}</p></div></a>
            ))}
            <a href={`mailto:${CONTACT.email}`} className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5"><Mail className="text-oxblood" /><div><p className="font-bold">Email</p><p className="text-dust">{CONTACT.email}</p></div></a>
            <a href={CONTACT.mapUrl} target="_blank" rel="noreferrer" className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5"><MapPin className="text-oxblood" /><div><p className="font-bold">The ranch</p><p className="text-dust">{CONTACT.farm.line1}, {CONTACT.farm.line2}</p></div></a>
            <Link href="/catalog?kind=mail" className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5" data-track="contact_catalog"><BookOpen className="text-oxblood" /><div><p className="font-bold">Want a sale book in the mail?</p><p className="text-dust">Request a printed catalog →</p></div></Link>
          </div>
        </Reveal>
        <Reveal delay={0.1} className="space-y-6">
          <div className="relative hidden aspect-[16/9] overflow-hidden rounded-3xl lg:block"><Image src="/img/site/barn.jpg" alt="High Point Genetics sale barn" fill sizes="50vw" className="object-cover" /></div>
          <ContactForm />
        </Reveal>
      </section>
    </div>
  );
}
