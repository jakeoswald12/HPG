"use client";
import { useEffect, useState } from "react";
import { Segmented } from "@/components/DataTable";
import BreedingBook from "@/components/repro/BreedingBook";
import CalvingBook from "@/components/repro/CalvingBook";

/* One tab for the whole year of cows: the breeding book, the calving book, and weaning weights.
   The switch at the top picks which one; ?view=calving or ?view=weaning opens straight to it. */

type View = "breeding" | "calving" | "weaning";
const VIEWS = [["breeding", "Breeding"], ["calving", "Calving"], ["weaning", "Weaning"]] as const;

export default function BreedingPage() {
  const [view, setView] = useState<View>("breeding");
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "calving" || v === "weaning") setView(v);
  }, []);
  const pick = (v: View) => {
    setView(v);
    const url = new URL(window.location.href);
    if (v === "breeding") url.searchParams.delete("view"); else url.searchParams.set("view", v);
    window.history.replaceState(null, "", url);
  };
  const head = <>
    <h1 className="h1 page-title">Breeding</h1>
    <Segmented label="Show" value={view} onChange={pick} options={VIEWS} />
  </>;
  return view === "breeding" ? <BreedingBook head={head} /> : <CalvingBook head={head} mode={view} onMode={pick} />;
}
