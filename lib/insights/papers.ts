/** Research white papers shown under More → Insights. Newest first. */
export type Paper = { slug: string; no: number; title: string; subtitle: string; date: string; minutes: number; tags: string[] };

export const PAPERS: Paper[] = [
  {
    slug: "price-drivers",
    no: 1,
    title: "What Buyers Pay For",
    subtitle: "756 bulls, five sales (2022–2026): what raises price, what lowers it, and what doesn't matter at all.",
    date: "2026-11-29",
    minutes: 8,
    tags: ["Sale data", "EPDs", "Market"],
  },
];
