export type EventSettings = {
  volume_discount?: { start_at?: number; max_pct?: number };
  take_home_credit_per_bull?: number;
  in_person_start?: number;
  online_start?: number;
};

/** Volume discount: the nth bull a buyer purchases (in sale order) gets n% off,
 *  starting at the 3rd bull, capped at 10%. Matches the 2023–2026 receipt sheets. */
export function volumePct(position: number, s?: EventSettings) {
  const start = s?.volume_discount?.start_at ?? 3;
  const max = s?.volume_discount?.max_pct ?? 10;
  if (position < start) return 0;
  return Math.min(position, max);
}

export type Line = { price: number; position: number; pct: number; discount: number; net: number };

export function priceLines(prices: number[], s?: EventSettings): Line[] {
  return prices.map((price, i) => {
    const pct = volumePct(i + 1, s);
    const discount = Math.round(price * pct) / 100;
    return { price, position: i + 1, pct, discount, net: price - discount };
  });
}

export function invoiceTotals(opts: {
  lines: Line[];
  takeHomeBulls: number;
  perBull: number;
  otherDiscount: number;
  creditApplied: number;
}) {
  const subtotal = opts.lines.reduce((a, l) => a + l.price, 0);
  const volume = opts.lines.reduce((a, l) => a + l.discount, 0);
  const takeHome = opts.takeHomeBulls * opts.perBull;
  const total = subtotal - volume - takeHome - opts.otherDiscount - opts.creditApplied;
  return { subtotal, volume, takeHome, total: Math.round(total * 100) / 100 };
}
