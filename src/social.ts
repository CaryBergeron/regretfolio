// Captions and hashtags for featured receipts posted to RegretFolio's own social accounts.
// Shared by the worker (what actually posts) and /admin (the preview), so both match.

import { ASSETS, type AssetId } from './shared';

export const PLATFORMS = ['facebook', 'instagram', 'x'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_NAMES: Record<Platform, string> = { facebook: 'Facebook', instagram: 'Instagram', x: 'X' };

export const DISCLAIMER = 'Hypothetical. Not investment advice.';
export const SITE_URL = 'https://regretfolio.com';

// Numbers captured from the receipt when the user opted in.
export type CardFacts = {
  spentCents: number;
  worthCents: number;
  topCategory: string | null;
  bestAsset: AssetId | null;
  count: number;
};

const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const assetName = (id: AssetId | null) => ASSETS.find((a) => a.id === id)?.name ?? 'the market';

function vars(f: CardFacts) {
  const gap = f.worthCents - f.spentCents;
  return {
    spent: usd(f.spentCents),
    worth: usd(f.worthCents),
    gap: usd(Math.abs(gap)),
    category: (f.topCategory ?? 'stuff').toLowerCase(),
    asset: assetName(f.bestAsset),
    count: String(f.count),
    regrets: f.count === 1 ? 'regret' : 'regrets',
  };
}

// Rotating caption formats. {placeholders} are filled from the card's numbers.
// The disclaimer, link and hashtags are added per platform by buildPost, never here.
export const TEMPLATES: { name: string; text: string }[] = [
  { name: 'Story', text: 'Someone logged {spent} in regret purchases, mostly {category}. Invested instead, it would be {worth} today. 🧾 What\'s your regret?' },
  { name: 'Receipt', text: 'Today\'s regret receipt: {spent} spent → {worth} if invested. Still worth it?' },
  { name: 'Rate it', text: 'Rate this regret 1 to 10 👇\n\n{spent} on {category} and friends. Invested, it would be {worth} now. Best pick: {asset}.' },
  { name: 'Gap', text: 'A {gap} regret gap across {count} {regrets}. One anonymous receipt, zero judgment (ok, a little).' },
  { name: 'Question', text: 'Would you rather have the {category}, or {worth}? Someone chose the {category}. 🧾' },
];

export function fillTemplate(text: string, f: CardFacts) {
  const v = vars(f) as Record<string, string>;
  return text.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
}

const CASHTAG_OK = new Set(ASSETS.filter((a) => a.kind !== 'rate').map((a) => a.id));

export function defaultTags(f: CardFacts): Record<Platform, string> {
  const cash = f.bestAsset && CASHTAG_OK.has(f.bestAsset) ? ` $${f.bestAsset}` : '';
  return {
    x: `#RegretFolio #personalfinance${cash}`,
    facebook: '#RegretFolio #personalfinance #investing',
    instagram: '#RegretFolio #personalfinance #moneytok #investing #budgeting #FOMO #savingmoney',
  };
}

const link = (p: Platform) => `${SITE_URL}/?utm_source=${p}&utm_medium=social&utm_campaign=featured`;

// The full text that goes out. X gets no link on purpose: the X API charges
// about 13x more for a post that contains a URL, and the card already shows regretfolio.com.
export function buildPost(platform: Platform, caption: string, tags: string) {
  const body = caption.trim().replace(new RegExp(`\\s*${DISCLAIMER.replace(/\./g, '\\.')}\\s*$`), '');
  const t = tags.trim();
  if (platform === 'facebook') return `${body}\n\n${DISCLAIMER}\nWhat's yours worth? ${link('facebook')}${t ? `\n\n${t}` : ''}`;
  if (platform === 'instagram') return `${body}\n\n${DISCLAIMER}\nSee what yours are worth: link in bio.${t ? `\n.\n${t}` : ''}`;
  return `${body}\n\n${DISCLAIMER}${t ? `\n${t}` : ''}`;
}

// X counts most emoji and CJK as 2 and every URL as 23.
export function xLength(text: string) {
  let n = 0;
  for (const ch of text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))) n += ch.codePointAt(0)! > 0x10ff ? 2 : 1;
  return n;
}
export const X_LIMIT = 280;
