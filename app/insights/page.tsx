import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { PAPERS } from "@/lib/insights/papers";
import { shortDate } from "@/lib/format";

export const metadata = { title: "Insights · High Point Genetics" };

export default function Insights() {
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 md:py-8">
      <div>
        <h1 className="h1 page-title">Insights</h1>
        <p className="text-stone-500">Short research reports built from your own sale and herd records.</p>
      </div>
      <div className="space-y-3">
        {PAPERS.map((p) => (
          <Link key={p.slug} href={`/insights/${p.slug}`} className="card block transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99]">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Lightbulb className="h-6 w-6" /></span>
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wider text-stone-400">White paper No. {p.no} · {shortDate(p.date)} · {p.minutes} min read</div>
                <div className="mt-0.5 text-xl font-bold tracking-tight text-stone-900">{p.title}</div>
                <p className="mt-1 text-[15px] text-stone-600">{p.subtitle}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{p.tags.map((t) => <span key={t} className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">{t}</span>)}</div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
