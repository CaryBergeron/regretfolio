import { ASSETS, type AssetId } from '../shared';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const money = (cents: number) => usd.format(cents / 100);
export const moneyShort = (cents: number) => (cents % 100 === 0 ? usd0.format(cents / 100) : usd.format(cents / 100));
export const signedMoney = (cents: number) => (cents >= 0 ? '+' : '−') + usd.format(Math.abs(cents) / 100);
export const pct = (worth: number, spent: number) => (spent ? ((worth - spent) / spent) * 100 : 0);
export const pctText = (p: number) => `${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}%`;
export const assetName = (id: AssetId) => ASSETS.find((a) => a.id === id)?.name ?? id;
export const assetLabel = (id: AssetId) => ASSETS.find((a) => a.id === id)?.label ?? id;

export const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function shortDate(day: string) {
  const d = new Date(day + 'T12:00:00');
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function parseDollars(s: string): number | null {
  const n = Number(s.replace(/[$,\s]/g, ''));
  if (!isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}
