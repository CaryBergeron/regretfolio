import type { DashboardData } from '../../shared';

const W = 340, H = 140, PAD_TOP = 14, PAD_BOTTOM = 8;

// Two lines: what you spent (dashed) and what it would be worth (solid), with the gap shaded.
export function GapChart({ series, height = 170 }: { series: DashboardData['series']; height?: number }) {
  if (series.length < 2) return <div style={{ height }} />;
  const max = Math.max(...series.map((p) => Math.max(p.spentCents, p.worthCents)), 1);
  const min = Math.min(...series.map((p) => Math.min(p.spentCents, p.worthCents)), 0);
  const x = (i: number) => (i / (series.length - 1)) * W;
  const y = (v: number) => PAD_TOP + (1 - (v - min) / (max - min || 1)) * (H - PAD_TOP - PAD_BOTTOM);
  const worth = series.map((p, i) => `${x(i).toFixed(1)},${y(p.worthCents).toFixed(1)}`);
  const spent = series.map((p, i) => `${x(i).toFixed(1)},${y(p.spentCents).toFixed(1)}`);
  const last = series[series.length - 1];
  const behind = last.worthCents < last.spentCents;
  const color = behind ? 'var(--down)' : 'var(--accent)';
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
      aria-label={`Chart: what you spent versus what it would be worth if invested, over the selected range.`} style={{ display: 'block' }}>
      <polygon points={[...worth, ...spent.slice().reverse()].join(' ')} fill={color} style={{ fillOpacity: 'var(--gap-opacity)' } as React.CSSProperties} />
      <polyline points={spent.join(' ')} fill="none" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      <polyline points={worth.join(' ')} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
