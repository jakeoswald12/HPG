import Image from "next/image";
import { notFound } from "next/navigation";
import { getCatalog, rpc } from "@/lib/catalog";
import { ageLabel, titleCase, topCalls } from "@/lib/bulls";
import { CONTACT, SALE } from "@/lib/config";
import PrintNow from "@/components/PrintNow";
import { Mark } from "@/components/Logo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bull list (print)", robots: { index: false } };

export default async function PrintList({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [all, list] = await Promise.all([getCatalog(), rpc<{ items: string[]; owner_first: string | null } | null>("site_list", { p_token: id, p_visitor: null }, false).catch(() => null)]);
  if (!list) notFound();
  const bulls = list.items.map((x) => all.find((b) => b.id === x)).filter(Boolean).sort((a, b) => a!.seq.localeCompare(b!.seq)) as typeof all;
  return (
    <div className="mx-auto max-w-[8in] bg-white p-6 text-ink print:p-0">
      <PrintNow />
      <header className="flex items-center justify-between border-b-2 border-ink pb-3">
        <div className="flex items-center gap-3"><Mark className="h-10 w-auto" /><p className="text-[11px] tracking-widest text-dust uppercase">{SALE.title} · {SALE.dateLabel}</p></div>
        <div className="text-right text-[11px] leading-snug text-soil"><p>{list.owner_first ? `${list.owner_first}'s list` : "My list"} · {bulls.length} bulls</p><p>Brian {CONTACT.brian.phone}</p></div>
      </header>
      <table className="mt-4 w-full text-[11px]">
        <thead><tr className="border-b border-ink/30 text-left text-[9.5px] tracking-wider text-dust uppercase"><th className="py-1.5">Lot</th><th></th><th>Bull</th><th>Born</th><th>CED</th><th>BW</th><th>WW</th><th>YW</th><th>Milk</th><th>Marb</th><th>$M</th><th>$B</th><th className="w-20">Bid limit</th></tr></thead>
        <tbody>
          {bulls.map((b) => (
            <tr key={b.id} className="break-inside-avoid border-b border-ink/10 align-top">
              <td className="py-2 pr-2 font-display text-[18px] leading-none">{b.lot}</td>
              <td className="py-2 pr-2">{b.photo ? <Image src={b.photo} alt="" width={70} height={46} className="rounded object-cover" /> : null}</td>
              <td className="py-2 pr-2"><p className="font-bold">{b.name}</p><p className="text-dust">{b.breed} · {titleCase(b.sire)} × {titleCase(b.mgs)}</p><p className="text-oxblood">{topCalls(b, 3).map((c) => `Top ${c.pct}% ${c.label}`).join(" · ")}</p></td>
              <td className="py-2 pr-2 whitespace-nowrap">{ageLabel(b.birth)}</td>
              {["CED", "BW", "WW", "YW", "Milk", "Marb", "$M", "$B"].map((t) => <td key={t} className="py-2 pr-1 tabular-nums">{b.epd?.[t] ?? "—"}</td>)}
              <td className="py-2"><div className="mt-3 border-b border-ink/40" /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-[10px] text-dust">EPDs from the American Angus Association, current as of the date shown on each bull&apos;s page. Online list: {process.env.NEXT_PUBLIC_SITE_URL || "highpointbulls.com"}/list/{id}</p>
    </div>
  );
}
