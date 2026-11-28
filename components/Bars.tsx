/** Diverging bar: score in "standard deviations", + right (better), − left (worse). */
export function Diverging({ value, max = 2 }: { value: number; max?: number }) {
  const v = Math.max(-max, Math.min(max, value || 0));
  const w = (Math.abs(v) / max) * 50;
  return (
    <div className="relative h-4 w-full rounded bg-neutral-100">
      <div className="absolute left-1/2 top-0 h-4 w-px bg-neutral-400" />
      <div className={`absolute top-0 h-4 rounded ${v >= 0 ? "bg-green-600" : "bg-red-600"}`} style={{ left: v >= 0 ? "50%" : `${50 - w}%`, width: `${w}%`, opacity: 0.75 }} />
    </div>
  );
}

/** Tiny line chart for trends. */
export function Spark({ points, height = 120 }: { points: { x: number | string; y: number }[]; height?: number }) {
  if (points.length < 2) return <div className="text-sm text-neutral-500">Not enough years of data yet.</div>;
  const W = 600, H = height, pad = 28;
  const ys = points.map((p) => p.y); const lo = Math.min(...ys), hi = Math.max(...ys); const span = hi - lo || 1;
  const X = (i: number) => pad + (i / (points.length - 1)) * (W - 2 * pad);
  const Y = (y: number) => H - pad - ((y - lo) / span) * (H - 2 * pad);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <polyline fill="none" stroke="#111" strokeWidth="2" points={points.map((p, i) => `${X(i)},${Y(p.y)}`).join(" ")} />
      {points.map((p, i) => (
        <g key={i}><circle cx={X(i)} cy={Y(p.y)} r="3.5" fill="#111" />
          <text x={X(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#666">{p.x}</text>
          <text x={X(i)} y={Y(p.y) - 8} textAnchor="middle" fontSize="11" fill="#111">{Math.round(p.y * 100) / 100}</text></g>
      ))}
    </svg>
  );
}
