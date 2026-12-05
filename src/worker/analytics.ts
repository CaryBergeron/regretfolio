// Product analytics. Provider-swappable; currently PostHog's HTTP capture API.
// Rules: never send amounts, values, notes, names or email. Only allowlisted props pass.
import type { Env } from './env';

const ALLOWED: Record<string, string[]> = {
  landing_viewed: ['utm_source', 'utm_medium', 'utm_campaign', 'ref_code', 'platform'],
  signup_started: ['method'],
  signup_completed: ['method', 'ref_code', 'utm_source', 'utm_campaign'],
  regret_logged: ['asset_tickers', 'asset_count', 'category_id', 'is_backdated', 'is_first', 'regret_count_bucket'],
  regret_edited: ['is_backdated', 'asset_tickers', 'asset_count'],
  regret_deleted: [],
  dashboard_viewed: ['regret_count_bucket', 'plan'],
  share_card_created: ['card_type'],
  share_card_shared: ['channel'],
  share_card_feature_opt_in: [],
  referral_link_opened: ['ref_code', 'is_logged_in'],
  upgrade_viewed: ['trigger'],
  checkout_started: ['plan_interval', 'has_coupon'],
  subscription_started: ['plan_interval', 'coupon_id', 'is_comp', 'ref_code'],
  subscription_canceled: ['plan_interval', 'months_active'],
  referral_reward_granted: ['rewards_total'],
  pwa_installed: [],
  pro_waitlist_joined: ['source'],
  pro_waitlist_left: ['source'],
  weekly_email_clicked: ['email_type']
};

// Events the browser may send through /api/track. Everything else is server-only.
export const CLIENT_EVENTS = new Set([
  'landing_viewed', 'signup_started', 'dashboard_viewed', 'share_card_created', 'share_card_shared', 'share_card_feature_opt_in', 'upgrade_viewed', 'pwa_installed'
]);

export const countBucket = (n: number) => (n <= 1 ? '1' : n <= 5 ? '2-5' : '6+');

function clean(event: string, props: Record<string, unknown> = {}) {
  const allowed = ALLOWED[event];
  if (!allowed) return null;
  const out: Record<string, string | number | boolean | string[]> = {};
  for (const k of allowed) {
    const v = props[k];
    if (typeof v === 'string') out[k] = v.slice(0, 64);
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === 'string').slice(0, 10).map((x) => x.slice(0, 16));
  }
  return out;
}

export async function track(env: Env, distinctId: string, event: string, props?: Record<string, unknown>,
  personProps?: Record<string, string>) {
  const properties = clean(event, props);
  if (!properties || !env.POSTHOG_KEY) return;
  const host = env.POSTHOG_HOST || 'https://us.i.posthog.com';
  const body = {
    api_key: env.POSTHOG_KEY, event, distinct_id: distinctId,
    properties: { ...properties, $process_person_profile: personProps ? true : undefined, ...(personProps ? { $set: personProps } : {}) }
  };
  try {
    await fetch(`${host}/i/v0/e/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) { console.error('analytics', e); }
}
