// Featured receipts: opted-in share cards → owner approval queue → scheduled posts on
// RegretFolio's own Facebook, Instagram and X. Nothing posts unless the owner approved
// the item AND turned the schedule on (or pressed "Post now").

import type { Env } from './env';
import { ASSET_IDS, type AssetId } from '../shared';
import { buildPost, defaultTags, fillTemplate, PLATFORMS, TEMPLATES, type CardFacts, type Platform } from '../social';
import { configured, postTo, type PostResult } from './social-adapters';
import { dashboard } from './portfolio';

export const TIME_ZONE = 'America/Denver';

export type SocialSettings = { enabled: boolean; hours: number[]; platforms: Record<Platform, boolean> };
const DEFAULTS: SocialSettings = { enabled: false, hours: [11, 18], platforms: { facebook: true, instagram: true, x: true } };

export async function getSettings(env: Env): Promise<SocialSettings> {
  const rows = (await env.DB.prepare('SELECT key, value FROM social_settings').all<{ key: string; value: string }>()).results;
  const s = structuredClone(DEFAULTS);
  for (const r of rows) {
    try {
      const v = JSON.parse(r.value);
      if (r.key === 'enabled') s.enabled = v === true;
      if (r.key === 'hours' && Array.isArray(v)) s.hours = cleanHours(v);
      if (r.key === 'platforms' && v && typeof v === 'object') for (const p of PLATFORMS) if (typeof v[p] === 'boolean') s.platforms[p] = v[p];
    } catch { /* ignore a bad row */ }
  }
  return s;
}

const cleanHours = (v: unknown[]) => [...new Set(v.map(Number).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))].sort((a, b) => a - b).slice(0, 6);

export async function saveSettings(env: Env, body: Partial<SocialSettings>) {
  const cur = await getSettings(env);
  const next: SocialSettings = {
    enabled: typeof body.enabled === 'boolean' ? body.enabled : cur.enabled,
    hours: Array.isArray(body.hours) ? cleanHours(body.hours) : cur.hours,
    platforms: { ...cur.platforms },
  };
  if (body.platforms) for (const p of PLATFORMS) if (typeof body.platforms[p] === 'boolean') next.platforms[p] = body.platforms[p];
  if (!next.hours.length) next.hours = DEFAULTS.hours;
  const put = (k: string, v: unknown) => env.DB.prepare('INSERT INTO social_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, JSON.stringify(v));
  await env.DB.batch([put('enabled', next.enabled), put('hours', next.hours), put('platforms', next.platforms)]);
  return next;
}

// ---------- User side ----------

// Opt a share in. The numbers come from the server's own view of the user's regrets,
// worked out the same way the card is (top category by spend, best asset by gain).
export async function submitFeatured(env: Env, userId: string, shareId: string, jpg: Uint8Array) {
  const share = await env.DB.prepare('SELECT id FROM shares WHERE id = ? AND user_id = ?').bind(shareId, userId).first();
  if (!share) return { error: 'Share not found.' };
  const d = await dashboard(env, userId, 'ALL');
  if (!d.totals.count) return { error: 'Log a regret first.' };
  const top = [...d.recent].sort((a, b) => b.totalSpentCents - a.totalSpentCents)[0];
  const best = [...d.assets].sort((a, b) => (b.worthCents - b.spentCents) - (a.worthCents - a.spentCents))[0];
  const facts: CardFacts = {
    spentCents: d.totals.spentCents, worthCents: d.totals.worthCents,
    topCategory: top?.category ?? null, bestAsset: best?.asset ?? null, count: d.totals.count,
  };
  const n = (await env.DB.prepare('SELECT COUNT(*) n FROM featured_posts').first<{ n: number }>())?.n ?? 0;
  const caption = fillTemplate(TEMPLATES[n % TEMPLATES.length].text, facts);
  const tags = defaultTags(facts);
  // One receipt per user waits in the queue at a time: a newer one replaces it.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM featured_posts WHERE user_id = ? AND status IN ('pending','approved')").bind(userId),
    env.DB.prepare(`INSERT INTO featured_posts (share_id, user_id, card_jpg, spent_cents, worth_cents, top_category, best_asset, regret_count,
                      caption, tags_x, tags_facebook, tags_instagram) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(share_id) DO NOTHING`)
      .bind(shareId, userId, jpg, facts.spentCents, facts.worthCents, facts.topCategory, facts.bestAsset, facts.count,
        caption, tags.x, tags.facebook, tags.instagram),
  ]);
  return { ok: true };
}

export async function withdrawFeatured(env: Env, userId: string) {
  const r = await env.DB.prepare("DELETE FROM featured_posts WHERE user_id = ? AND status IN ('pending','approved')").bind(userId).run();
  return { ok: true, removed: r.meta.changes ?? 0 };
}

export async function myFeatured(env: Env, userId: string) {
  return env.DB.prepare(`SELECT share_id shareId, status, created_at createdAt FROM featured_posts
                         WHERE user_id = ? ORDER BY id DESC LIMIT 1`).bind(userId).first<{ shareId: string; status: string; createdAt: string }>();
}

// ---------- Owner side ----------

type Row = {
  id: number; share_id: string; status: string; spent_cents: number; worth_cents: number; top_category: string | null;
  best_asset: string | null; regret_count: number; caption: string; tags_x: string; tags_facebook: string; tags_instagram: string;
  results: string | null; reviewed_at: string | null; posted_at: string | null; created_at: string;
};

const facts = (r: Row): CardFacts => ({
  spentCents: r.spent_cents, worthCents: r.worth_cents, topCategory: r.top_category,
  bestAsset: ASSET_IDS.includes(r.best_asset as AssetId) ? (r.best_asset as AssetId) : null, count: r.regret_count,
});
const tagsOf = (r: Row): Record<Platform, string> => ({ x: r.tags_x, facebook: r.tags_facebook, instagram: r.tags_instagram });

export async function adminQueue(env: Env) {
  const rows = (await env.DB.prepare(`SELECT id, share_id, status, spent_cents, worth_cents, top_category, best_asset, regret_count, caption,
      tags_x, tags_facebook, tags_instagram, results, reviewed_at, posted_at, created_at FROM featured_posts
      ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'failed' THEN 1 WHEN 'approved' THEN 2 WHEN 'posting' THEN 3 ELSE 4 END,
               CASE WHEN status IN ('posted','rejected') THEN -id ELSE id END
      LIMIT 100`).all<Row>()).results;
  const settings = await getSettings(env);
  return {
    settings,
    configured: configured(env),
    timeZone: TIME_ZONE,
    nextSlot: nextSlot(settings),
    items: rows.map((r) => ({
      id: r.id, shareId: r.share_id, status: r.status, facts: facts(r), caption: r.caption, tags: tagsOf(r),
      results: r.results ? JSON.parse(r.results) : {}, reviewedAt: r.reviewed_at, postedAt: r.posted_at, createdAt: r.created_at,
    })),
  };
}

export async function reviewItem(env: Env, id: number, b: { action?: string; caption?: string; tags?: Partial<Record<Platform, string>> }) {
  const row = await env.DB.prepare('SELECT * FROM featured_posts WHERE id = ?').bind(id).first<Row>();
  if (!row) return { error: 'Not found.' };
  const caption = typeof b.caption === 'string' && b.caption.trim() ? b.caption.trim().slice(0, 1500) : row.caption;
  const t = tagsOf(row);
  for (const p of PLATFORMS) if (typeof b.tags?.[p] === 'string') t[p] = b.tags[p]!.replace(/\s+/g, ' ').trim().slice(0, 400);
  const status = b.action === 'approve' ? 'approved' : b.action === 'reject' ? 'rejected' : b.action === 'unapprove' ? 'pending' : row.status;
  if (['posted', 'posting'].includes(row.status) && status !== row.status) return { error: 'Already posted.' };
  await env.DB.prepare(`UPDATE featured_posts SET caption = ?, tags_x = ?, tags_facebook = ?, tags_instagram = ?, status = ?,
      reviewed_at = CASE WHEN ? != status THEN datetime('now') ELSE reviewed_at END WHERE id = ?`)
    .bind(caption, t.x, t.facebook, t.instagram, status, status, id).run();
  return { ok: true };
}

// Post one item to every platform that is switched on, configured, and not already done.
export async function publishItem(env: Env, id: number): Promise<{ ok: boolean; results: Record<string, PostResult & { at: string }>; error?: string }> {
  const row = await env.DB.prepare("SELECT * FROM featured_posts WHERE id = ? AND status IN ('approved','failed')").bind(id).first<Row & { card_jpg: ArrayBuffer | number[] }>();
  if (!row) return { ok: false, results: {}, error: 'Only approved items can post.' };
  const settings = await getSettings(env);
  const conf = configured(env);
  const prior: Record<string, PostResult & { at: string }> = row.results ? JSON.parse(row.results) : {};
  const targets = PLATFORMS.filter((p) => settings.platforms[p] && conf[p] && !prior[p]?.ok);
  if (!targets.length) return { ok: false, results: prior, error: 'No platform is both switched on and connected.' };

  // Claim it so an overlapping cron run can't post it twice.
  const claim = await env.DB.prepare("UPDATE featured_posts SET status = 'posting' WHERE id = ? AND status IN ('approved','failed')").bind(id).run();
  if (!claim.meta.changes) return { ok: false, results: prior, error: 'Already posting.' };

  const jpg = row.card_jpg instanceof ArrayBuffer ? new Uint8Array(row.card_jpg) : new Uint8Array(row.card_jpg);
  const imageUrl = `${env.APP_URL}/api/featured/${row.share_id}/card.jpg`;
  const results = { ...prior };
  for (const p of targets) {
    const text = buildPost(p, row.caption, tagsOf(row)[p]);
    results[p] = { ...(await postTo(env, p, { text, imageUrl, jpg })), at: new Date().toISOString() };
  }
  const allOk = targets.every((p) => results[p].ok);
  const anyOk = PLATFORMS.some((p) => results[p]?.ok);
  await env.DB.prepare(`UPDATE featured_posts SET status = ?, results = ?, posted_at = CASE WHEN ? THEN COALESCE(posted_at, datetime('now')) ELSE posted_at END WHERE id = ?`)
    .bind(allOk ? 'posted' : 'failed', JSON.stringify(results), anyOk ? 1 : 0, id).run();
  return { ok: allOk, results };
}

const denverHour = (d = new Date()) => Number(new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', hourCycle: 'h23' }).format(d));

function nextSlot(s: SocialSettings) {
  if (!s.enabled) return null;
  const now = Date.now();
  for (let i = 1; i <= 48; i++) {
    const d = new Date(Math.ceil(now / 3600000) * 3600000 + (i - 1) * 3600000);
    if (s.hours.includes(denverHour(d))) return d.toISOString();
  }
  return null;
}

// Hourly cron: at each chosen Denver hour, post the oldest approved receipt.
export async function runSchedule(env: Env) {
  const s = await getSettings(env);
  if (!s.enabled || !s.hours.includes(denverHour())) return { skipped: 'not a posting hour' };
  const recent = await env.DB.prepare("SELECT 1 FROM featured_posts WHERE posted_at > datetime('now', '-45 minutes')").first();
  if (recent) return { skipped: 'posted recently' };
  const next = await env.DB.prepare("SELECT id FROM featured_posts WHERE status = 'approved' ORDER BY reviewed_at, id LIMIT 1").first<{ id: number }>();
  if (!next) return { skipped: 'queue empty' };
  return publishItem(env, next.id);
}
