"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PAGE_SIZE, Pager } from "@/components/DataTable";

export { PAGE_SIZE };

/** Page number that goes back to the first page whenever `resetKey` changes (new season, filter, search…). */
export function usePage(resetKey: unknown) {
  const [page, setPage] = useState(0);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) { setKey(resetKey); setPage(0); }
  return [page, setPage] as const;
}

/** A book table in a frame of fixed height (it scrolls inside, header stays put), 50 rows a page with Previous / Next under it. */
export function BookBox({ children, resetKey, page, total, onPage, noun }: { children: ReactNode; resetKey?: unknown; page: number; total: number; onPage: (p: number) => void; noun: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: 0 }); }, [resetKey]);
  return (
    <div className="space-y-2">
      <div ref={ref} className="table-wrap table-fill max-h-[65vh] overflow-auto">{children}</div>
      {total > PAGE_SIZE && <Pager page={page} total={total} onPage={onPage} noun={noun} />}
    </div>
  );
}
