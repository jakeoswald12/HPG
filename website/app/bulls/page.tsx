import Gate from "@/components/Gate";
import { Suspense } from "react";
import BullFinder from "@/components/BullFinder";
import { getCatalog } from "@/lib/catalog";
import { SALE } from "@/lib/config";

export const revalidate = 300;
export const metadata = { title: "The Bulls", description: `Every bull in the ${SALE.title} — matched to your herd, with videos, photos, EPDs and notes.` };

export default async function BullsPage() {
  const bulls = await getCatalog();
  return (
    <div className="pt-[72px]">
      <Gate><Suspense><BullFinder bulls={bulls} /></Suspense></Gate>
    </div>
  );
}
