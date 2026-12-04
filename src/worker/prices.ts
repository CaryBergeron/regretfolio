// Price data. Providers are swappable: anything that returns daily closes works.
import { ASSETS, type AssetId } from '../shared';
import { addDays, today } from './dates';
import { isDev, type Env } from './env';

export type DailyClose = { day: string; close: number };

export interface PriceProvider {
  fetchDaily(asset: AssetId, from: string, to: string): Promise<DailyClose[]>;
}

// Tiingo: stocks/ETFs via the end-of-day API, crypto via the crypto API.
class TiingoProvider implements PriceProvider {
  constructor(private token: string) {}

  async fetchDaily(asset: AssetId, from: string, to: string): Promise<DailyClose[]> {
    const kind = ASSETS.find((a) => a.id === asset)!.kind;
    const headers = { Authorization: `Token ${this.token}`, 'Content-Type': 'application/json' };
    if (kind === 'stock') {
      const url = `https://api.tiingo.com/tiingo/daily/${asset.toLowerCase()}/prices?startDate=${from}&endDate=${to}&resampleFreq=daily`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`Tiingo ${asset} ${res.status}`);
      const rows = (await res.json()) as { date: string; adjClose?: number; close: number }[];
      // Adjusted close accounts for splits and dividends, which is what "if you had bought" means.
      return rows.map((r) => ({ day: r.date.slice(0, 10), close: r.adjClose ?? r.close }));
    }
    const ticker = `${asset.toLowerCase()}usd`;
    const url = `https://api.tiingo.com/tiingo/crypto/prices?tickers=${ticker}&startDate=${from}&endDate=${addDays(to, 1)}&resampleFreq=1day`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`Tiingo ${asset} ${res.status}`);
    const data = (await res.json()) as { priceData: { date: string; close: number }[] }[];
    return (data[0]?.priceData ?? []).map((r) => ({ day: r.date.slice(0, 10), close: r.close }));
  }
}

// Savings: a fixed APY compounded daily. "Price" is the growth of $1 since 2018-01-01.
class RateProvider implements PriceProvider {
  async fetchDaily(asset: AssetId, from: string, to: string): Promise<DailyClose[]> {
    const apy = ASSETS.find((a) => a.id === asset)!.apy ?? 0;
    const origin = Date.parse('2018-01-01T00:00:00Z');
    const out: DailyClose[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const years = (Date.parse(d + 'T00:00:00Z') - origin) / (365 * 86400000);
      out.push({ day: d, close: Math.pow(1 + apy, years) });
    }
    return out;
  }
}

// Fake prices for local development without an API key. Deterministic, trends upward with noise.
class FakeProvider implements PriceProvider {
  async fetchDaily(asset: AssetId, from: string, to: string): Promise<DailyClose[]> {
    const base: Record<AssetId, number> = { BTC: 60000, ETH: 3000, SOL: 150, NVDA: 120, TSLA: 250, AAPL: 200, AMZN: 180, MSFT: 400, GOOGL: 170, META: 500, VOO: 500, QQQ: 450, BND: 72, HYSA: 1 };
    const out: DailyClose[] = [];
    const kind = ASSETS.find((a) => a.id === asset)!.kind;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const dow = new Date(d + 'T00:00:00Z').getUTCDay();
      if (kind === 'stock' && (dow === 0 || dow === 6)) continue;
      const t = Date.parse(d) / 86400000 - 19000;
      const seed = asset.charCodeAt(0) + asset.charCodeAt(1);
      const close = base[asset] * (1 + t * 0.0006 * (seed % 5 + 1) / 3) * (1 + 0.05 * Math.sin(t / 9 + seed));
      out.push({ day: d, close: Math.max(close, base[asset] * 0.2) });
    }
    return out;
  }
}

export function provider(env: Env, asset?: AssetId): PriceProvider {
  if (asset && ASSETS.find((a) => a.id === asset)?.kind === 'rate') return new RateProvider();
  if (env.TIINGO_API_KEY) return new TiingoProvider(env.TIINGO_API_KEY);
  if (isDev(env)) return new FakeProvider();
  throw new Error('TIINGO_API_KEY is not set');
}

// Make sure the cache covers [from, to] for an asset, fetching only the missing edges.
export async function ensureCoverage(env: Env, asset: AssetId, from: string, to: string) {
  const cov = await env.DB.prepare('SELECT from_day, to_day FROM price_coverage WHERE asset = ?')
    .bind(asset).first<{ from_day: string; to_day: string }>();
  const ranges: [string, string][] = [];
  if (!cov) ranges.push([from, to]);
  else {
    if (from < cov.from_day) ranges.push([from, addDays(cov.from_day, -1)]);
    if (to > cov.to_day) ranges.push([addDays(cov.to_day, 1), to]);
  }
  if (!ranges.length) return;
  const p = provider(env, asset);
  for (const [a, b] of ranges) {
    const rows = await p.fetchDaily(asset, a, b);
    const stmts = rows.map((r) =>
      env.DB.prepare('INSERT OR REPLACE INTO prices (asset, day, close) VALUES (?, ?, ?)').bind(asset, r.day, r.close));
    for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  }
  const newFrom = cov && cov.from_day < from ? cov.from_day : from;
  // Today's close may not exist yet, so only mark coverage through yesterday when fetching up to today.
  const safeTo = to >= today() ? addDays(today(), -1) : to;
  const newTo = cov && cov.to_day > safeTo ? cov.to_day : safeTo;
  await env.DB.prepare('INSERT OR REPLACE INTO price_coverage (asset, from_day, to_day) VALUES (?, ?, ?)')
    .bind(asset, newFrom, newTo).run();
}

// The most recent close on or before `day` (weekends and holidays use the prior trading day).
export async function closeOnOrBefore(env: Env, asset: AssetId, day: string) {
  await ensureCoverage(env, asset, addDays(day, -10), day);
  return env.DB.prepare('SELECT day, close FROM prices WHERE asset = ? AND day <= ? ORDER BY day DESC LIMIT 1')
    .bind(asset, day).first<{ day: string; close: number }>();
}

// Daily refresh, run by the cron trigger.
export async function refreshAll(env: Env) {
  const to = today();
  for (const a of ASSETS) {
    try { await ensureCoverage(env, a.id, addDays(to, -7), to); }
    catch (e) { console.error('price refresh failed', a.id, e); }
  }
}
