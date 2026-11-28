export const money = (n: number | null | undefined, cents = false) =>
  n == null || Number.isNaN(Number(n))
    ? "—"
    : Number(n).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: cents ? 2 : 0,
        maximumFractionDigits: cents ? 2 : 0,
      });
export const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const fullName = (p?: { first_name?: string | null; last_name?: string | null } | null) =>
  p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() : "";
