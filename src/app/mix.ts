import type { Mix } from '../shared';

// Set one asset's share and spread the rest across the others in proportion
// to their current shares, so the split always adds up to exactly 100%
// and every asset keeps at least 1%.
export function rebalance(mix: Mix, i: number, value: number): Mix {
  const n = mix.length;
  if (n === 1) return [{ ...mix[0], pct: 100 }];
  const v = Math.min(100 - (n - 1), Math.max(1, Math.round(value)));
  const others = mix.map((m, j) => ({ j, w: m.pct })).filter((o) => o.j !== i);
  const totalW = others.reduce((s, o) => s + o.w, 0);
  const spare = 100 - v - others.length; // what's left after giving each other asset 1%
  const shares = others.map((o) => {
    const x = (spare * (totalW ? o.w : 1)) / (totalW || others.length);
    return { j: o.j, pct: 1 + Math.floor(x), frac: x - Math.floor(x) };
  });
  let left = 100 - v - shares.reduce((s, o) => s + o.pct, 0);
  [...shares].sort((a, b) => b.frac - a.frac).forEach((o) => { if (left > 0) { o.pct++; left--; } });
  const byJ = new Map(shares.map((o) => [o.j, o.pct]));
  return mix.map((m, j) => ({ ...m, pct: j === i ? v : byJ.get(j)! }));
}
