"use client";
import type { ComponentType } from "react";
import type { BoardProps } from "./shared";
import { PhenoBoard, SpreadBoard, StandingBoard, TrendBoard } from "./trend";
import { BendersBoard, CorrBoard, DistBoard, ExplorerBoard } from "./explore";
import { CowsBoard, DamsBoard, GenomicsBoard, SireProgBoard, SireUseBoard } from "./herd";
import { LineupBoard, MoversBoard, ShowcaseBoard } from "./sale";
import { MatingBoard, PriceBoard, ReportCardBoard, SireLinesBoard } from "./genetics";
import { SireFinderBoard } from "./sireFinder";

export type { BoardProps };
type Board = { title: string; blurb: string; C: ComponentType<BoardProps>; ownFilters?: boolean };

export const BOARDS: Record<string, Board> = {
  sirefinder: { title: "Sire Finder", blurb: "Herd sires for sale across the country and AI sires, matched to the genetics you want", C: SireFinderBoard, ownFilters: true },
  card: { title: "Herd report card", blurb: "Where the herd beats or trails the breed, trait by trait", C: ReportCardBoard, ownFilters: true },
  sirelines: { title: "Sire lines", blurb: "Every sire's progeny, sale prices and index averages", C: SireLinesBoard, ownFilters: true },
  price: { title: "What drives price", blurb: "Which EPDs buyers actually pay for at auction", C: PriceBoard, ownFilters: true },
  mating: { title: "Mating planner", blurb: "Best sires for a cow, with inbreeding checks", C: MatingBoard, ownFilters: true },
  trend: { title: "Genetic trend", blurb: "Several EPDs on one chart, by birth year", C: TrendBoard },
  spread: { title: "Spread & uniformity", blurb: "Every animal by year, and how consistent each crop is", C: SpreadBoard },
  standing: { title: "Breed standing ladder", blurb: "Share of each crop in the breed's top 10 / 25 / 50%", C: StandingBoard },
  pheno: { title: "Measured performance", blurb: "Actual adjusted weights, scrotal and ultrasound by year", C: PhenoBoard },
  explorer: { title: "Trait explorer", blurb: "Any trait against any other: clusters, hotspots, outliers", C: ExplorerBoard },
  corr: { title: "Trait correlations", blurb: "Which EPDs move together in this herd", C: CorrBoard },
  dist: { title: "Then vs now", blurb: "Compare the distribution of two eras of calves", C: DistBoard },
  benders: { title: "Curve benders", blurb: "Animals that break the usual genetic trade-offs", C: BendersBoard },
  cows: { title: "Cow herd profile", blurb: "Age structure and maternal strength vs the breed", C: CowsBoard },
  dams: { title: "Dam productivity", blurb: "Which cows raise the best calves", C: DamsBoard },
  sireuse: { title: "Sire usage", blurb: "Which bulls sired each calf crop", C: SireUseBoard },
  sireprog: { title: "Sire progeny", blurb: "How each sire's calves compare to the herd", C: SireProgBoard },
  genomics: { title: "Genomics & accuracy", blurb: "Testing coverage and EPD reliability", C: GenomicsBoard },
  lineup: { title: "Sale bull lineup", blurb: "The bulls in the upcoming sale, against the breed", C: LineupBoard, ownFilters: true },
  movers: { title: "EPD movers", blurb: "Week-to-week EPD changes for the sale bulls", C: MoversBoard, ownFilters: true },
  showcase: { title: "Buyer showcase", blurb: "The herd's story for buyers, printable", C: ShowcaseBoard, ownFilters: true },
};
export const SECTIONS: { label: string; boards: string[] }[] = [
  { label: "Herd summary", boards: ["card", "sirelines", "price", "mating"] },
  { label: "Sire Finder", boards: ["sirefinder"] },
  { label: "Herd over time", boards: ["trend", "spread", "standing", "pheno"] },
  { label: "Explore", boards: ["explorer", "corr", "dist", "benders"] },
  { label: "Cows & sires", boards: ["cows", "dams", "sireuse", "sireprog", "genomics"] },
  { label: "Sale", boards: ["lineup", "movers"] },
  { label: "For buyers", boards: ["showcase"] },
];
