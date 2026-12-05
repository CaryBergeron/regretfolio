import { ASSET_IDS, type AssetId, type DashboardData, type RegretRow } from '../shared';
import { addDays, addMonths, daysBetween, today } from './dates';
import type { Env } from './env';
import { ensureCoverage } from './prices';

export type Alloc = { regret_id: string; asset: AssetId; amount_cents: number; units: number };
export type Regret = { id: string; amount_cents: number; spent_on: string; category: string; note: string; repeat: string | null; ends_on: string | null };
// One hypothetical purchase of one asset. A monthly regret becomes one payment per month.
export type Payment = { regretId: string; day: string; asset: AssetId; cents: number; units: number };
type CloseAt = (a: AssetId, day: string) => number | null;

export const RANGES: Record<string, number | null> = { '1W': 7, '1M': 30, '3M': 91, '1Y': 365, ALL: null };

async function loadUserData(env: Env, userId: string) {
  const regrets = (await env.DB.prepare(
    'SELECT id, amount_cents, spent_on, category, note, repeat, ends_on FROM regrets WHERE user_id = ? ORDER BY spent_on DESC, created_at DESC'
  ).bind(userId).all<Regret>()).results;
  const allocs = (await env.DB.prepare(
    'SELECT a.regret_id, a.asset, a.amount_cents, a.units FROM allocations a JOIN regrets r ON r.id = a.regret_id WHERE r.user_id = ?'
  ).bind(userId).all<Alloc>()).results;
  return { regrets, allocs };
}

// Load closes for assets from `from` onward. closeAt gives the last close on or before a day.
export async function priceLookup(env: Env, assets: AssetId[], from: string) {
  const series = new Map<AssetId, { day: string; close: number }[]>();
  for (const a of assets) {
    const rows = (await env.DB.prepare('SELECT day, close FROM prices WHERE asset = ? AND day >= ? ORDER BY day')
      .bind(a, addDays(from, -10)).all<{ day: string; close: number }>()).results;
    series.set(a, rows);
  }
  const latest = (a: AssetId) => { const s = series.get(a) ?? []; return s.length ? s[s.length - 1] : null; };
  const closeAt: CloseAt = (a, day) => {
    const s = series.get(a) ?? [];
    let lo = 0, hi = s.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (s[mid].day <= day) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans >= 0 ? s[ans].close : null;
  };
  return { latest, closeAt };
}

// Payment dates for a regret: just spent_on, or every day / weekday / week / month
// from spent_on through ends_on or today.
const MAX_PAYMENTS = 4000;
export function paymentDays(spentOn: string, repeat: string | null, endsOn: string | null, t = today()) {
  if (!repeat) return [spentOn];
  const end = endsOn && endsOn < t ? endsOn : t;
  const out: string[] = [];
  if (repeat === 'monthly') {
    for (let k = 0; k < 600; k++) { const d = addMonths(spentOn, k); if (d > end) break; out.push(d); }
    return out;
  }
  const step = repeat === 'weekly' ? 7 : 1;
  for (let d = spentOn; d <= end && out.length < MAX_PAYMENTS; d = addDays(d, step)) {
    if (repeat === 'weekdays') { const wd = new Date(d + 'T00:00:00Z').getUTCDay(); if (wd === 0 || wd === 6) continue; }
    out.push(d);
  }
  return out.length ? out : [spentOn];
}

// Expand stored allocations into payments. The first payment uses the stored units;
// later monthly payments buy at that month's close.
export function expand(regrets: Regret[], allocs: Alloc[], closeAt: CloseAt, t = today()): Payment[] {
  const byId = new Map(regrets.map((r) => [r.id, r]));
  const out: Payment[] = [];
  for (const a of allocs) {
    const r = byId.get(a.regret_id); if (!r) continue;
    paymentDays(r.spent_on, r.repeat, r.ends_on, t).forEach((day, k) => {
      if (k === 0) return out.push({ regretId: r.id, day, asset: a.asset, cents: a.amount_cents, units: a.units });
      const close = closeAt(a.asset, day);
      if (close) out.push({ regretId: r.id, day, asset: a.asset, cents: a.amount_cents, units: a.amount_cents / 100 / close });
    });
  }
  return out;
}


export async function listRegrets(env: Env, userId: string): Promise<RegretRow[]> {
  const { regrets, allocs } = await loadUserData(env, userId);
  const assets = [...new Set(allocs.map((a) => a.asset))];
  const monthly = regrets.filter((r) => r.repeat);
  const from = monthly.length ? monthly.map((r) => r.spent_on).sort()[0] : today();
  if (monthly.length) await coverAll(env, assets, from);
  const { latest, closeAt } = await priceLookup(env, assets, from);
  const payments = expand(regrets, allocs, closeAt);
  return regrets.map((r) => toRow(r, payments, latest));
}

async function coverAll(env: Env, assets: AssetId[], from: string) {
  for (const a of assets) {
    try { await ensureCoverage(env, a, addDays(from, -10), addDays(today(), -1)); }
    catch (e) { console.error('coverage', a, e); }
  }
}

function toRow(r: Regret, payments: Payment[], latest: (a: AssetId) => { close: number } | null): RegretRow {
  const mine = payments.filter((p) => p.regretId === r.id);
  const worth = mine.reduce((s, p) => s + p.units * (latest(p.asset)?.close ?? 0) * 100, 0);
  const days = new Set(mine.map((p) => p.day));
  return { id: r.id, amountCents: r.amount_cents, spentOn: r.spent_on, category: r.category, note: r.note,
    worthCents: Math.round(worth), assets: [...new Set(mine.map((p) => p.asset))],
    repeat: (r.repeat as RegretRow['repeat']) || null, endsOn: r.ends_on, payments: Math.max(1, days.size),
    totalSpentCents: mine.reduce((s, p) => s + p.cents, 0) };
}

export async function dashboard(env: Env, userId: string, range: string): Promise<DashboardData> {
  const { regrets, allocs } = await loadUserData(env, userId);
  const empty: DashboardData = { totals: { spentCents: 0, worthCents: 0, count: 0 }, streak: { current: 0, best: 0 },
    assets: [], recent: [], series: [], markers: [], pricesAsOf: null };
  if (!regrets.length) return empty;

  const t = today();
  const earliest = regrets[regrets.length - 1].spent_on;
  const assets = [...new Set(allocs.map((a) => a.asset))];
  // Fill any gap in the cache through yesterday (cheap when already covered).
  await coverAll(env, assets, earliest);

  const days = RANGES[range] ?? null;
  const start = days == null || daysBetween(earliest, t) < days ? earliest : addDays(t, -days);
  const { latest, closeAt } = await priceLookup(env, assets, earliest);
  const payments = expand(regrets, allocs, closeAt, t).sort((x, y) => x.day.localeCompare(y.day));

  // Totals and per-asset rows use the latest close we have.
  let worth = 0, spent = 0;
  const perAsset = new Map<AssetId, { spent: number; worth: number }>();
  for (const p of payments) {
    const v = p.units * (latest(p.asset)?.close ?? 0) * 100;
    worth += v; spent += p.cents;
    const a = perAsset.get(p.asset) ?? { spent: 0, worth: 0 };
    a.spent += p.cents; a.worth += v; perAsset.set(p.asset, a);
  }

  // Chart series: spent so far vs. what it would be worth, sampled to at most ~365 points.
  const total = daysBetween(start, t);
  const step = Math.max(1, Math.ceil(total / 365));
  const series: DashboardData['series'] = [];
  const sampleDays: string[] = [];
  for (let i = 0; i <= total; i += step) sampleDays.push(addDays(start, i));
  if (sampleDays[sampleDays.length - 1] !== t) sampleDays.push(t);
  for (const d of sampleDays) {
    let s = 0, w = 0;
    for (const p of payments) {
      if (p.day > d) break;
      s += p.cents;
      const close = d === t ? latest(p.asset)?.close ?? null : closeAt(p.asset, d);
      w += close == null ? p.cents : p.units * close * 100;
    }
    series.push({ day: d, spentCents: s, worthCents: Math.round(w) });
  }

  // Regret-free streaks, counted in whole days, only since the account was created
  // (backdated regrets from before sign-up don't create fake streaks). Subscriptions
  // renewing automatically don't break a streak; only newly logged regrets do.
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
    recent: regrets.slice(0, 5).map((r) => toRow(r, payments, latest)),
    series,
    markers: regrets.filter((r) => r.spent_on >= start).map((r) => {
      const row = toRow(r, payments, latest);
      return { id: r.id, day: r.spent_on, label: r.note || r.category, category: r.category, amountCents: r.amount_cents, worthCents: row.worthCents, repeat: row.repeat };
    }),
    pricesAsOf: asOf
  };
}
