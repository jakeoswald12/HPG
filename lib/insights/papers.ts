/** Research white papers shown under More → Insights. Newest first. */
export type Paper = { slug: string; title: string; subtitle: string; date: string };

export const PAPERS: Paper[] = [
  {
    slug: "money-cows",
    title: "The Money Cows",
    subtitle: "Which cows really make the money, what they have in common, and which ones to build around.",
    date: "2026-11-29",
  },
  {
    slug: "price-drivers",
    title: "What Buyers Pay For",
    subtitle: "What raises a bull's price, what lowers it, and what buyers ignore.",
    date: "2026-11-29",
  },
];
