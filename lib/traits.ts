/** AAA EPD and $Value traits. dir: +1 higher is better, -1 lower is better, 0 depends on the program. */
export type Trait = { key: string; label: string; group: "Production" | "Management" | "Maternal" | "Carcass" | "$Values"; dir: 1 | -1 | 0; decimals: number; aliases?: string[] };

export const TRAITS: Trait[] = [
  { key: "CED", label: "Calving ease direct", group: "Production", dir: 1, decimals: 0 },
  { key: "BW", label: "Birth weight", group: "Production", dir: -1, decimals: 1, aliases: ["BIRTH WT EPD", "BWT"] },
  { key: "WW", label: "Weaning weight", group: "Production", dir: 1, decimals: 0, aliases: ["WWT"] },
  { key: "YW", label: "Yearling weight", group: "Production", dir: 1, decimals: 0, aliases: ["YWT"] },
  { key: "RADG", label: "Residual avg. daily gain", group: "Production", dir: 1, decimals: 2 },
  { key: "DMI", label: "Dry matter intake", group: "Production", dir: -1, decimals: 2 },
  { key: "YH", label: "Yearling height", group: "Production", dir: 0, decimals: 1 },
  { key: "SC", label: "Scrotal circumference", group: "Production", dir: 1, decimals: 2 },
  { key: "Doc", label: "Docility", group: "Management", dir: 1, decimals: 0, aliases: ["DOC"] },
  { key: "Claw", label: "Claw set", group: "Management", dir: -1, decimals: 2, aliases: ["CLAW"] },
  { key: "Angle", label: "Foot angle", group: "Management", dir: -1, decimals: 2, aliases: ["ANGLE", "ANG"] },
  { key: "PAP", label: "Pulmonary arterial pressure", group: "Management", dir: -1, decimals: 2 },
  { key: "HS", label: "Hair shed", group: "Management", dir: -1, decimals: 2 },
  { key: "HP", label: "Heifer pregnancy", group: "Maternal", dir: 1, decimals: 1 },
  { key: "CEM", label: "Calving ease maternal", group: "Maternal", dir: 1, decimals: 0 },
  { key: "Milk", label: "Maternal milk", group: "Maternal", dir: 0, decimals: 0, aliases: ["MILK"] },
  { key: "Teat", label: "Teat size", group: "Maternal", dir: 1, decimals: 2, aliases: ["TEAT"] },
  { key: "UDDR", label: "Udder suspension", group: "Maternal", dir: 1, decimals: 2, aliases: ["UDDER", "Udder"] },
  { key: "FL", label: "Foot score", group: "Management", dir: 0, decimals: 2 },
  { key: "MW", label: "Mature weight", group: "Maternal", dir: 0, decimals: 0 },
  { key: "MH", label: "Mature height", group: "Maternal", dir: 0, decimals: 1 },
  { key: "$EN", label: "Cow energy value", group: "$Values", dir: 1, decimals: 0, aliases: ["EN", "$En"] },
  { key: "CW", label: "Carcass weight", group: "Carcass", dir: 1, decimals: 0 },
  { key: "Marb", label: "Marbling", group: "Carcass", dir: 1, decimals: 2, aliases: ["MARB"] },
  { key: "RE", label: "Ribeye area", group: "Carcass", dir: 1, decimals: 2, aliases: ["REA"] },
  { key: "Fat", label: "Fat thickness", group: "Carcass", dir: 0, decimals: 3, aliases: ["FAT"] },
  { key: "$M", label: "Maternal weaned calf value", group: "$Values", dir: 1, decimals: 0, aliases: ["M", "$MW"] },
  { key: "$W", label: "Weaned calf value", group: "$Values", dir: 1, decimals: 0, aliases: ["W"] },
  { key: "$F", label: "Feedlot value", group: "$Values", dir: 1, decimals: 0, aliases: ["F"] },
  { key: "$G", label: "Grid value", group: "$Values", dir: 1, decimals: 0, aliases: ["G"] },
  { key: "$B", label: "Beef value", group: "$Values", dir: 1, decimals: 0, aliases: ["B"] },
  { key: "$C", label: "Combined value", group: "$Values", dir: 1, decimals: 0, aliases: ["C"] },
];
export const TRAIT = Object.fromEntries(TRAITS.map((t) => [t.key, t]));
export const KEY_TRAITS = ["CED", "BW", "WW", "YW", "Milk", "Marb", "RE", "$M", "$W", "$B", "$C"];

export type Eval = { epd?: Record<string, number>; acc?: Record<string, number>; pct?: Record<string, number>; perf?: Record<string, number | string> };

export const epd = (e: Eval | null | undefined, k: string): number | null => {
  const v = e?.epd?.[k];
  return v == null || Number.isNaN(Number(v)) ? null : Number(v);
};
export const fmt = (k: string, v: number | null | undefined) =>
  v == null ? "—" : `${v > 0 && !k.startsWith("$") ? "+" : ""}${k.startsWith("$") ? "$" : ""}${Number(v).toFixed(TRAIT[k]?.decimals ?? 2)}`;
