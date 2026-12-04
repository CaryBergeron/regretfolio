// Shared between the worker and the app.

export type AssetId = 'BTC' | 'ETH' | 'NVDA' | 'TSLA' | 'AAPL' | 'VOO';

export const ASSETS: { id: AssetId; name: string; label: string; kind: 'crypto' | 'stock' }[] = [
  { id: 'BTC', name: 'Bitcoin', label: 'Bitcoin (BTC)', kind: 'crypto' },
  { id: 'NVDA', name: 'NVIDIA', label: 'NVIDIA (NVDA)', kind: 'stock' },
  { id: 'VOO', name: 'S&P 500 (VOO)', label: 'S&P 500 (VOO)', kind: 'stock' },
  { id: 'TSLA', name: 'Tesla', label: 'Tesla (TSLA)', kind: 'stock' },
  { id: 'ETH', name: 'Ethereum', label: 'Ethereum (ETH)', kind: 'crypto' },
  { id: 'AAPL', name: 'Apple', label: 'Apple (AAPL)', kind: 'stock' }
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
};

export type Me = { email: string; usualMix: Mix; theme: 'light' | 'dark' | 'system'; plan: string; isAdmin?: boolean };

export type AdminStats = {
  users: { total: number; last24h: number; last7d: number; last30d: number; activated: number };
  regrets: { total: number; totalCents: number; worthCents: number; last7d: number };
  active: { last7d: number; last30d: number };
  plans: { pro: number; comped: number };
  signupsByDay: { day: string; n: number }[];
  recent: { email: string; createdAt: string; plan: string; source: string | null; regrets: number; lastRegret: string | null }[];
  sources: { source: string; n: number }[];
  categories: { category: string; n: number; cents: number }[];
};
