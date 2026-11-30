/* Contact statuses. Each person has one (chosen on their profile). Anyone who has bought and has no status set
   counts as a Customer. The People tab can filter by several statuses at once. */

export const STATUSES = [
  { key: "cold", label: "Cold lead", tone: "bg-sky-50 text-sky-800 ring-sky-200" },
  { key: "warm", label: "Warm prospect", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  { key: "customer", label: "Customer", tone: "bg-brand-50 text-brand-700 ring-brand-100" },
  { key: "closed", label: "Closed", tone: "bg-stone-100 text-stone-600 ring-stone-200" },
] as const;
export type StatusKey = (typeof STATUSES)[number]["key"];
export const statusLabel = (k: string) => STATUSES.find((s) => s.key === k)?.label ?? k;
export const statusTone = (k: string) => STATUSES.find((s) => s.key === k)?.tone ?? "bg-stone-100 text-stone-600 ring-stone-200";

/** A contact has one status. If none is set, anyone who has bought counts as a Customer.
    (Returned as a list so the People table and its multi-select filter can use it directly.) */
export function effectiveStatuses(stored: string[] | null | undefined, head: number): StatusKey[] {
  const set = (stored ?? []).find((k) => STATUSES.some((s) => s.key === k)) as StatusKey | undefined;
  return set ? [set] : head > 0 ? ["customer"] : [];
}
