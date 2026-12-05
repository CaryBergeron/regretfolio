// Shared between the worker and the app.

export type AssetId =
  | 'BTC' | 'ETH' | 'SOL'
  | 'NVDA' | 'TSLA' | 'AAPL' | 'AMZN' | 'MSFT' | 'GOOGL' | 'META'
  | 'VOO' | 'QQQ'
  | 'BND' | 'HYSA';

export type AssetGroup = 'Stocks' | 'Index funds' | 'Crypto' | 'Safer options';
export const ASSET_GROUPS: AssetGroup[] = ['Stocks', 'Index funds', 'Crypto', 'Safer options'];

// kind: 'stock' (Tiingo end-of-day, split/dividend adjusted), 'crypto' (Tiingo crypto),
// or 'rate' (a fixed annual yield compounded daily, for savings).
export type Asset = { id: AssetId; name: string; label: string; kind: 'crypto' | 'stock' | 'rate'; group: AssetGroup; apy?: number };

// High-yield savings rate used for the "savings account" comparison.
export const SAVINGS_APY = 0.04;

export const ASSETS: Asset[] = [
  { id: 'NVDA', name: 'NVIDIA', label: 'NVIDIA (NVDA)', kind: 'stock', group: 'Stocks' },
  { id: 'TSLA', name: 'Tesla', label: 'Tesla (TSLA)', kind: 'stock', group: 'Stocks' },
  { id: 'AAPL', name: 'Apple', label: 'Apple (AAPL)', kind: 'stock', group: 'Stocks' },
  { id: 'AMZN', name: 'Amazon', label: 'Amazon (AMZN)', kind: 'stock', group: 'Stocks' },
  { id: 'MSFT', name: 'Microsoft', label: 'Microsoft (MSFT)', kind: 'stock', group: 'Stocks' },
  { id: 'GOOGL', name: 'Google', label: 'Google (GOOGL)', kind: 'stock', group: 'Stocks' },
  { id: 'META', name: 'Meta', label: 'Meta (META)', kind: 'stock', group: 'Stocks' },
  { id: 'VOO', name: 'S&P 500 (VOO)', label: 'S&P 500 (VOO)', kind: 'stock', group: 'Index funds' },
  { id: 'QQQ', name: 'Nasdaq 100 (QQQ)', label: 'Nasdaq 100 (QQQ)', kind: 'stock', group: 'Index funds' },
  { id: 'BTC', name: 'Bitcoin', label: 'Bitcoin (BTC)', kind: 'crypto', group: 'Crypto' },
  { id: 'ETH', name: 'Ethereum', label: 'Ethereum (ETH)', kind: 'crypto', group: 'Crypto' },
  { id: 'SOL', name: 'Solana', label: 'Solana (SOL)', kind: 'crypto', group: 'Crypto' },
  { id: 'BND', name: 'Bonds (BND)', label: 'Total bond market (BND)', kind: 'stock', group: 'Safer options' },
  { id: 'HYSA', name: 'High-yield savings', label: `High-yield savings (${SAVINGS_APY * 100}% APY)`, kind: 'rate', group: 'Safer options', apy: SAVINGS_APY }
];

export const ASSET_IDS = ASSETS.map((a) => a.id);

export const CATEGORIES = [
  'Food & drink',
  'Nights out',
  'Shopping',
  'Subscriptions',
  'Gadgets',
  'Gaming',
  'Coffee & snacks',
  'Betting',
  'Other'
] as const;

export type Mix = { asset: AssetId; pct: number }[];

export type DashboardData = {
  totals: { spentCents: number; worthCents: number; count: number };
  streak: { current: number; best: number };
  assets: { asset: AssetId; spentCents: number; worthCents: number }[];
  recent: RegretRow[];
  series: { day: string; spentCents: number; worthCents: number }[];
  // One marker per regret inside the chart range, at the day it was bought (or started).
  markers: { id: string; day: string; label: string; category: string; amountCents: number; worthCents: number; repeat: RegretRow['repeat'] }[];
  pricesAsOf: string | null;
};

export type RegretRow = {
  id: string;
  amountCents: number;
  spentOn: string;
  category: string;
  note: string;
  worthCents: number;
  assets: AssetId[];
  // Repeating regrets run from spentOn until endsOn (null = still going).
  repeat: Repeat | null;
  endsOn: string | null;
  payments: number;
  totalSpentCents: number;
};

export type Me = { email: string; usualMix: Mix; theme: 'light' | 'dark' | 'system'; plan: string; isAdmin?: boolean; proWaitlist?: boolean; proAccess?: boolean; viewingAs?: boolean };

// How often a regret repeats. Monthly is free (subscriptions); the rest are Pro "habits".
export type Repeat = 'daily' | 'weekdays' | 'weekly' | 'monthly';
export const REPEATS: Repeat[] = ['daily', 'weekdays', 'weekly', 'monthly'];
export const PRO_REPEATS: Repeat[] = ['daily', 'weekdays', 'weekly'];
export const REPEAT_LABEL: Record<Repeat, string> = { daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month' };
export const REPEAT_SHORT: Record<Repeat, string> = { daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly', monthly: 'Monthly' };
export const REPEAT_UNIT: Record<Repeat, string> = { daily: '/day', weekdays: '/weekday', weekly: '/wk', monthly: '/mo' };

export type Alert = { id: string; regretId: string | null; label: string; thresholdCents: number; worthCents: number; firedAt: string | null };

export type AdminStats = {
  compedUsers: { id: string; email: string; since: string | null }[];
  stockRequests: { symbol: string; name: string | null; n: number; last: string }[];
  shares: {
    taps: { n: number; d7: number }; links: number; sharers: number;
    previews: { n: number; d7: number }; previewedLinks: number; visits: { n: number; d7: number }; signups: number;
    byChannel: { channel: string; n: number; completed: number }[];
    previewsBy: { agent: string; n: number }[];
  };
  users: { total: number; last24h: number; last7d: number; last30d: number; activated: number };
  regrets: { total: number; totalCents: number; worthCents: number; last7d: number };
  active: { last7d: number; last30d: number };
  plans: { pro: number; comped: number; waitlist: number };
  waitlistEmails: { email: string; joined: string; batch: string | null }[];
  waitlistBatches: { name: string; count: number; at: string }[];
  signupsByDay: { day: string; n: number }[];
  recent: { id: string; paying: boolean; email: string; createdAt: string; plan: string; source: string | null; regrets: number; lastRegret: string | null; waitlist: boolean }[];
  sources: { source: string; n: number }[];
  categories: { category: string; n: number; cents: number }[];
};

// Pro pricing shown on the sales page and the waitlist card (USD).
export const PRO_PRICING = { monthly: 4.99, yearly: 29.99, founding: 19.99 };

export type TickerHit = { ticker: string; name: string; kind: 'stock' | 'etf' | 'fund' | 'crypto' };
