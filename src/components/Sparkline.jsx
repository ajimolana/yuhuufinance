/**
 * Tiny line of the last month's closes. Green when it ended higher than it started, red when lower.
 * Decorative: the numbers next to it carry the information.
 */
export default function Sparkline({ values, height = 32 }) {
  const pts = (values || []).filter((v) => typeof v === 'number');
  if (pts.length < 2) return <svg className="spark" height={height} aria-hidden="true" />;

  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 100;
  const h = 30;
  const points = pts.map((v, i) => `${((i / (pts.length - 1)) * w).toFixed(2)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(2)}`);
  const dir = pts.at(-1) >= pts[0] ? 'up' : 'down';

  return (
    <svg className={`spark ${dir}`} viewBox={`0 0 ${w} ${h}`} height={height} preserveAspectRatio="none" aria-hidden="true">
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
