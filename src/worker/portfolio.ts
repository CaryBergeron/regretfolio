import { ASSET_IDS, type AssetId, type DashboardData, type RegretRow } from '../shared';
import { addDays, daysBetween, today } from './dates';
import type { Env } from './env';
import { ensureCoverage } from './prices';

type Alloc = { regret_id: string; asset: AssetId; amount_cents: number; units: number };
type Regret = { id: string; amount_cents: number; spent_on: string; category: string; note: string };

export const RANGES: Record<string, number | null> = { '1W': 7, '1M': 30, '3M': 91, '1Y': 365, ALL: null };

async function loadUserData(env: Env, userId: string) {
  const regrets = (await env.DB.prepare(
    'SELECT id, amount_cents, spent_on, category, note FROM regrets WHERE user_id = ? ORDER BY spent_on DESC, created_at DESC'
  ).bind(userId).all<Regret>()).results;
  const allocs = (await env.DB.prepare(
    'SELECT a.regret_id, a.asset, a.amount_cents, a.units FROM allocations a JOIN regrets r ON r.id = a.regret_id WHERE r.user_id = ?'
  ).bind(userId).all<Alloc>()).results;
  return { regrets, allocs };
}

// Load closes for assets from `from` onward, as a forward-filling lookup.
async function priceLookup(env: Env, assets: AssetId[], from: string) {
  const series = new Map<AssetId, { day: string; close: number }[]>();
  for (const a of assets) {
    const rows = (await env.DB.prepare('SELECT day, close FROM prices WHERE asset = ? AND day >= ? ORDER BY day')
      .bind(a, addDays(from, -10)).all<{ day: string; close: number }>()).results;
    series.set(a, rows);
  }
  const latest = (a: AssetId) => { const s = series.get(a)!; return s.length ? s[s.length - 1] : null; };
  // Returns a function for increasing days (walks a cursor per asset).
  const walker = () => {
    const idx = new Map<AssetId, number>(assets.map((a) => [a, -1]));
    return (a: AssetId, day: string) => {
      const s = series.get(a)!; let i = idx.get(a)!;
      while (i + 1 < s.length && s[i + 1].day <= day) i++;
      idx.set(a, i);
      return i >= 0 ? s[i].close : null;
    };
  };
  return { latest, walker };
}

export async function listRegrets(env: Env, userId: string): Promise<RegretRow[]> {
  const { regrets, allocs } = await loadUserData(env, userId);
  const assets = [...new Set(allocs.map((a) => a.asset))];
  const { latest } = await priceLookup(env, assets, today());
  return regrets.map((r) => toRow(r, allocs, latest));
}

function toRow(r: Regret, allocs: Alloc[], latest: (a: AssetId) => { close: number } | null): RegretRow {
  const mine = allocs.filter((a) => a.regret_id === r.id);
  const worth = mine.reduce((s, a) => s + a.units * (latest(a.asset)?.close ?? 0) * 100, 0);
  return { id: r.id, amountCents: r.amount_cents, spentOn: r.spent_on, category: r.category, note: r.note,
    worthCents: Math.round(worth), assets: mine.map((a) => a.asset) };
}

export async function dashboard(env: Env, userId: string, range: string): Promise<DashboardData> {
  const { regrets, allocs } = await loadUserData(env, userId);
  const empty: DashboardData = { totals: { spentCents: 0, worthCents: 0, count: 0 }, streak: { current: 0, best: 0 },
    assets: [], recent: [], series: [], pricesAsOf: null };
  if (!regrets.length) return empty;

  const t = today();
  const earliest = regrets[regrets.length - 1].spent_on;
  const assets = [...new Set(allocs.map((a) => a.asset))];
  // Fill any gap in the cache through yesterday (cheap when already covered).
  for (const a of assets) {
    try { await ensureCoverage(env, a, addDays(earliest, -10), addDays(t, -1)); }
    catch (e) { console.error('coverage', a, e); }
  }

  const days = RANGES[range] ?? null;
  const start = days == null || daysBetween(earliest, t) < days ? earliest : addDays(t, -days);
  const { latest, walker } = await priceLookup(env, assets, start < earliest ? start : earliest);

  // Totals and per-asset rows use the latest close we have.
  let worth = 0;
  const perAsset = new Map<AssetId, { spent: number; worth: number }>();
  for (const a of allocs) {
    const v = a.units * (latest(a.asset)?.close ?? 0) * 100;
    worth += v;
    const p = perAsset.get(a.asset) ?? { spent: 0, worth: 0 };
    p.spent += a.amount_cents; p.worth += v; perAsset.set(a.asset, p);
  }
  const spent = regrets.reduce((s, r) => s + r.amount_cents, 0);

  // Chart series: spent so far vs. what it would be worth, sampled to at most ~120 points.
  const total = daysBetween(start, t);
  const step = Math.max(1, Math.ceil(total / 120));
  const byDate = new Map<string, string>(regrets.map((r) => [r.id, r.spent_on]));
  const sorted = [...allocs].sort((x, y) => byDate.get(x.regret_id)!.localeCompare(byDate.get(y.regret_id)!));
  const look = walker();
  const series: DashboardData['series'] = [];
  const sampleDays: string[] = [];
  for (let i = 0; i <= total; i += step) sampleDays.push(addDays(start, i));
  if (sampleDays[sampleDays.length - 1] !== t) sampleDays.push(t);
  for (const d of sampleDays) {
    let s = 0, w = 0;
    for (const a of sorted) {
      if (byDate.get(a.regret_id)! > d) break;
      s += a.amount_cents;
      const close = d === t ? latest(a.asset)?.close ?? null : look(a.asset, d);
      w += close == null ? a.amount_cents : a.units * close * 100;
    }
    series.push({ day: d, spentCents: s, worthCents: Math.round(w) });
  }

  // Regret-free streaks, counted in whole days, only since the account was created
  // (backdated regrets from before sign-up don't create fake streaks).
  const created = (await env.DB.prepare("SELECT substr(created_at, 1, 10) AS d FROM users WHERE id = ?")
    .bind(userId).first<{ d: string }>())?.d ?? t;
  const dates = [...new Set(regrets.map((r) => r.spent_on))].filter((d) => d >= created).sort();
  const marks = [created, ...dates];
  let best = 0;
  for (let i = 1; i < marks.length; i++) best = Math.max(best, daysBetween(marks[i - 1], marks[i]) - (i === 1 ? 0 : 1));
  const current = Math.max(0, daysBetween(marks[marks.length - 1], t));
  best = Math.max(best, current);

  const asOf = assets.map((a) => latest(a)?.day).filter(Boolean).sort().pop() ?? null;

  return {
    totals: { spentCents: spent, worthCents: Math.round(worth), count: regrets.length },
    streak: { current, best },
    assets: ASSET_IDS.filter((a) => perAsset.has(a))
      .map((a) => ({ asset: a, spentCents: perAsset.get(a)!.spent, worthCents: Math.round(perAsset.get(a)!.worth) }))
      .sort((x, y) => y.worthCents - x.worthCents),
    recent: regrets.slice(0, 5).map((r) => toRow(r, allocs, latest)),
    series,
    pricesAsOf: asOf
  };
}
