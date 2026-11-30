import Gate from "@/components/Gate";
import FavoritesView from "@/components/FavoritesView";
import { getCatalog, rpc } from "@/lib/catalog";

export const dynamic = "force-dynamic";

async function owner(id: string) {
  const r = await rpc<{ owner_first?: string | null } | null>("site_list", { p_token: id, p_visitor: null }, false).catch(() => null);
  return r?.owner_first ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const name = await owner(id);
  return { title: `${name ? `${name}'s` : "A"} bull list`, description: "Favorite bulls from the High Point Genetics sale offering.", robots: { index: false } };
}

export default async function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [bulls, name] = await Promise.all([getCatalog(), owner(id)]);
  return <div className="pt-[72px]"><Gate><FavoritesView bulls={bulls} listId={id} ownerName={name} shared /></Gate></div>;
}
