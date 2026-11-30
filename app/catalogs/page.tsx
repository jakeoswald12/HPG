"use client";
import { useEffect, useState } from "react";
import { BookOpen, ExternalLink } from "lucide-react";

// Sale books published on Pasture to Publish (Angus Media), newest first.
const BOOKS: { year: number; date: string; slug: string }[] = [
  { year: 2026, date: "Feb 28, 2026", slug: "highpointgenetics02282026api" },
  { year: 2025, date: "Feb 22, 2025", slug: "highpointgenetics02222025api" },
  { year: 2024, date: "Feb 24, 2024", slug: "highpointgenetics02242024api" },
  { year: 2023, date: "Feb 25, 2023", slug: "highpointgenetics02252023api" },
  { year: 2022, date: "Feb 26, 2022", slug: "highpointgenetics02262022api" },
];
const url = (slug: string) => `https://www.pasturetopublish.com/salebooks/ranch-637454504044176507/${slug}/flip-book/#1`;

export default function Catalogs() {
  const [year, setYear] = useState(BOOKS[0].year);
  useEffect(() => { const y = Number(new URLSearchParams(window.location.search).get("year")); if (BOOKS.some((b) => b.year === y)) setYear(y); }, []);
  const book = BOOKS.find((b) => b.year === year) ?? BOOKS[0];
  return (
    <div className="mx-auto w-full max-w-[1800px] flex flex-col gap-4 md:h-dvh px-4 md:px-5 py-6 md:py-6">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="h1 page-title">Sale books</h1>
        <a className="btn-ghost md:ml-auto" href={url(book.slug)} target="_blank" rel="noopener"><ExternalLink className="h-4 w-4" />Open full screen</a>
      </div>
      <div className="flex shrink-0 gap-2 overflow-x-auto pb-1">
        {BOOKS.map((b) => (
          <button key={b.year} onClick={() => { setYear(b.year); window.history.replaceState(null, "", `?year=${b.year}`); }}
            className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-left transition ${b.year === year ? "border-sel bg-sel text-white" : "border-stone-200 bg-white hover:bg-stone-50"}`}>
            <BookOpen className="h-4 w-4" />
            <span><span className="block text-[15px] font-semibold leading-tight">{b.year}</span><span className={`block text-xs ${b.year === year ? "text-stone-300" : "text-stone-500"}`}>{b.date}</span></span>
          </button>
        ))}
      </div>
      <div className="min-h-[70dvh] flex-1 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <iframe key={book.slug} src={url(book.slug)} title={`${book.year} sale book`} className="h-full min-h-[70dvh] w-full" allowFullScreen />
      </div>
      <p className="shrink-0 text-xs text-stone-500">Books before 2022 aren&apos;t online yet. Once we have the PDFs for earlier years they&apos;ll be added here.</p>
    </div>
  );
}
