import Gate from "@/components/Gate";
import FavoritesView from "@/components/FavoritesView";
import { getCatalog } from "@/lib/catalog";

export const revalidate = 300;
export const metadata = { title: "My favorites", robots: { index: false } };

export default async function FavoritesPage() {
  const bulls = await getCatalog();
  return <div className="pt-[72px]"><Gate><FavoritesView bulls={bulls} /></Gate></div>;
}
