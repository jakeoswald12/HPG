/* Contact statuses — the funnel a person moves through, left to right.

   Worked out automatically (in the v_customer_summary view, column auto_status):
   - Customer: has bought, and bought or attended at one of the last two sales held (or bought private treaty since).
   - Cold customer: has bought before, but neither bought nor attended at either of the last two sales.
   - Warm prospect: never bought, but has attended a sale (ever) or requested a catalog in the last two years.
   - Target: came from the Angus sale-report prospect list and hasn't engaged yet.
   - Cold lead: everyone else, including a target who scanned a mailer QR code or visited the website.
   Brian can also pick a status by hand (the person's `statuses` column). A hand pick sticks, with one exception:
   a lead pinned as Target, Cold lead or Warm prospect who then buys a bull becomes a Customer automatically.
   Closed is only ever set by hand (died, sold out, etc.). */

export const STATUSES = [
  { key: "target", label: "Target", tone: "bg-violet-50 text-violet-800 ring-violet-200", bar: "bg-violet-300" },
  { key: "cold", label: "Cold lead", tone: "bg-sky-50 text-sky-800 ring-sky-200", bar: "bg-sky-400" },
  { key: "warm", label: "Warm prospect", tone: "bg-amber-50 text-amber-800 ring-amber-200", bar: "bg-amber-400" },
  { key: "customer", label: "Customer", tone: "bg-emerald-100 text-emerald-800 ring-emerald-300", bar: "bg-emerald-700" },
  { key: "cold_customer", label: "Cold customer", tone: "bg-lime-50 text-lime-800 ring-lime-200", bar: "bg-lime-300" },
  { key: "closed", label: "Closed", tone: "bg-stone-100 text-stone-600 ring-stone-200", bar: "bg-stone-300" },
] as const;
export type StatusKey = (typeof STATUSES)[number]["key"];
const isKey = (k: unknown): k is StatusKey => STATUSES.some((s) => s.key === k);
export const statusLabel = (k: string) => STATUSES.find((s) => s.key === k)?.label ?? k;
export const statusTone = (k: string) => STATUSES.find((s) => s.key === k)?.tone ?? "bg-stone-100 text-stone-600 ring-stone-200";
export const statusBar = (k: string) => STATUSES.find((s) => s.key === k)?.bar ?? "bg-stone-300";

/** The status chosen by hand, if any. */
export const pinnedStatus = (stored: string[] | null | undefined): StatusKey | null => (stored ?? []).find(isKey) ?? null;

/** What the person shows as: a hand pick wins, except a pinned lead who has since bought counts as the automatic status. */
export function currentStatus(p: { statuses: string[] | null | undefined; auto_status?: string | null; head: number }): StatusKey {
  const pin = pinnedStatus(p.statuses);
  const auto: StatusKey = isKey(p.auto_status) ? p.auto_status : p.head > 0 ? "customer" : "cold";
  if (!pin) return auto;
  if ((pin === "target" || pin === "cold" || pin === "warm") && p.head > 0) return auto;
  // A hand-picked target who has since requested a catalog or come to a sale moves up on their own.
  if (pin === "target" && auto === "warm") return auto;
  return pin;
}

/** What to save when Brian picks `to`: picking the automatic status clears the hand pick so it keeps updating on its own. */
export function statusesFor(to: StatusKey, auto: string | null | undefined): string[] {
  return to === auto && to !== "closed" ? [] : [to];
}
