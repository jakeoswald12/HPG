import MailerBook from "@/components/MailerBook";
import { rpc } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Get your sale book", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const info = await rpc<{ first: string; requested: boolean } | null>("site_mailer_code", { p_code: code }, false).catch(() => null);
  return <MailerBook code={code.toUpperCase()} first={info?.first ?? null} already={!!info?.requested} />;
}
