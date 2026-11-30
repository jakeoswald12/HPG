import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { PAPERS } from "@/lib/insights/papers";

const longDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export const metadata = { title: "Insights · High Point Genetics" };

export default function Insights() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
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
                <div className="text-xs font-semibold uppercase tracking-wider text-stone-400">{longDate(p.date)}</div>
                <div className="mt-0.5 text-xl font-bold tracking-tight text-stone-900">{p.title}</div>
                <p className="mt-1 text-[15px] text-stone-600">{p.subtitle}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
