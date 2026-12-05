import { ASSETS, type TickerHit } from '../shared';
import type { Env } from './env';

// Ticker search behind one endpoint, shared by "Request a stock" (free) and the
// Pro any-ticker picker. Results are cached in D1 so typing doesn't burn Tiingo calls.
const TTL = 30 * 86400_000;
const KINDS: Record<string, TickerHit['kind']> = { stock: 'stock', etf: 'etf', 'mutual fund': 'fund', crypto: 'crypto' };

export const cleanQuery = (q: string) => q.trim().toLowerCase().replace(/^\$/, '').replace(/\s+/g, ' ').slice(0, 30);

export async function searchTickers(env: Env, raw: string): Promise<TickerHit[]> {
  const q = cleanQuery(raw);
  if (!q) return [];
  const cached = await env.DB.prepare('SELECT results, fetched_at FROM ticker_search_cache WHERE q = ?').bind(q).first<{ results: string; fetched_at: number }>();
  if (cached && Date.now() - cached.fetched_at < TTL) return JSON.parse(cached.results);

  let hits: TickerHit[];
  if (!env.TIINGO_API_KEY) hits = offline(q);   // dev without a key
  else {
    const res = await fetch(`https://api.tiingo.com/tiingo/utilities/search?query=${encodeURIComponent(q)}&limit=25`, {
      headers: { Authorization: `Token ${env.TIINGO_API_KEY}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Tiingo search ${res.status}`);
    const rows = await res.json<{ ticker?: string; name?: string; assetType?: string; countryCode?: string; isActive?: boolean }[]>();
    const seen = new Set<string>();
    hits = [];
    for (const r of rows) {
      const kind = KINDS[String(r.assetType ?? '').toLowerCase()];
      if (!kind || !r.ticker || r.isActive === false) continue;
      // US listings and crypto only (that's what we can price).
      if (kind !== 'crypto' && r.countryCode && r.countryCode.toUpperCase() !== 'US') continue;
      let ticker = r.ticker.toUpperCase();
      if (kind === 'crypto') { if (!ticker.endsWith('USD')) continue; ticker = ticker.slice(0, -3); }
      if (seen.has(ticker)) continue;
      seen.add(ticker);
      hits.push({ ticker, name: (r.name ?? ticker).slice(0, 80), kind });
      if (hits.length >= 8) break;
    }
  }
  await env.DB.prepare('INSERT OR REPLACE INTO ticker_search_cache (q, results, fetched_at) VALUES (?, ?, ?)').bind(q, JSON.stringify(hits), Date.now()).run();
  return hits;
}

function offline(q: string): TickerHit[] {
  const extra: TickerHit[] = [
    { ticker: 'COST', name: 'Costco Wholesale Corp', kind: 'stock' }, { ticker: 'DOGE', name: 'Dogecoin', kind: 'crypto' },
    { ticker: 'NFLX', name: 'Netflix Inc', kind: 'stock' }, { ticker: 'DASH', name: 'DoorDash Inc', kind: 'stock' },
    { ticker: 'SBUX', name: 'Starbucks Corp', kind: 'stock' }, { ticker: 'GOOG', name: 'Alphabet Inc Class C', kind: 'stock' },
  ];
  const all: TickerHit[] = [...ASSETS.filter((a) => a.kind !== 'rate').map((a) => ({ ticker: a.id, name: a.name, kind: a.kind === 'crypto' ? 'crypto' as const : 'stock' as const })), ...extra];
  return all.filter((h) => h.ticker.toLowerCase().startsWith(q) || h.name.toLowerCase().includes(q)).slice(0, 8);
}
