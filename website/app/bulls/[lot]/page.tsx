import Gate from "@/components/Gate";
import { notFound } from "next/navigation";
import BullDetail from "@/components/BullDetail";
import { getBull, getCatalog } from "@/lib/catalog";
import { titleCase } from "@/lib/bulls";

export const revalidate = 300;

export async function generateStaticParams() {
  const all = await getCatalog().catch(() => []);
  return all.map((b) => ({ lot: b.lot }));
}

export async function generateMetadata({ params }: { params: Promise<{ lot: string }> }) {
  const { lot } = await params;
  const { bull } = await getBull(decodeURIComponent(lot));
  if (!bull) return {};
  return {
    title: `Lot ${bull.lot} · ${bull.name}`,
    description: `${bull.breed} bull by ${titleCase(bull.sire)}. ${bull.desc?.slice(0, 140) ?? ""}`,
    openGraph: bull.photo ? { images: [bull.photo] } : undefined,
  };
}

export default async function BullPage({ params }: { params: Promise<{ lot: string }> }) {
  const { lot } = await params;
  const { bull, all } = await getBull(decodeURIComponent(lot));
  if (!bull) notFound();
  return <div className="pt-[72px]"><Gate><BullDetail key={bull.id} bull={bull} all={all} /></Gate></div>;
}
