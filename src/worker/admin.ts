// Private owner dashboard. Access is limited to owner emails, matched by
// SHA-256 hash (ADMIN_EMAIL_SHA256 in wrangler.jsonc, so no address sits in the
// repo) or listed in plain text in the optional ADMIN_EMAILS dashboard variable.
import type { Env } from './env';
import type { AdminStats } from '../shared';
import { sha256 } from './auth';
import { expand, priceLookup } from './portfolio';

const list = (v?: string) => (v ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

export async function isAdminEmail(env: Env, email: string | null | undefined) {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  if (list(env.ADMIN_EMAILS).includes(e)) return true;
  return list(env.ADMIN_EMAIL_SHA256).includes(await sha256(e));
}

const n = (r: Record<string, unknown> | null, k = 'n') => Number(r?.[k] ?? 0);

export async function adminStats(env: Env): Promise<AdminStats> {
  const db = env.DB;
  const one = (sql: string) => db.prepare(sql).first<Record<string, unknown>>();
  const [
    total, d1, d7, d30, activated,
    rTotal, r7, active7, active30,
    pro, comped, waitlist, daily, recent, sources, categories,
  ] = await Promise.all([
    one(`SELECT COUNT(*) n FROM users`),
    one(`SELECT COUNT(*) n FROM users WHERE created_at >= datetime('now','-1 day')`),
    one(`SELECT COUNT(*) n FROM users WHERE created_at >= datetime('now','-7 days')`),
    one(`SELECT COUNT(*) n FROM users WHERE created_at >= datetime('now','-30 days')`),
    one(`SELECT COUNT(DISTINCT user_id) n FROM regrets`),
    one(`SELECT COUNT(*) n, COALESCE(SUM(amount_cents),0) cents FROM regrets`),
    one(`SELECT COUNT(*) n FROM regrets WHERE created_at >= datetime('now','-7 days')`),
    one(`SELECT COUNT(DISTINCT user_id) n FROM regrets WHERE created_at >= datetime('now','-7 days')`),
    one(`SELECT COUNT(DISTINCT user_id) n FROM regrets WHERE created_at >= datetime('now','-30 days')`),
    one(`SELECT COUNT(*) n FROM users WHERE plan = 'pro' AND stripe_customer_id IS NOT NULL`),
    one(`SELECT COUNT(*) n FROM users WHERE plan = 'pro' AND stripe_customer_id IS NULL`),
    one(`SELECT COUNT(*) n FROM users WHERE pro_waitlist_at IS NOT NULL AND plan = 'free'`),
    db.prepare(`SELECT date(created_at) day, COUNT(*) n FROM users WHERE created_at >= datetime('now','-30 days') GROUP BY day ORDER BY day`).all<{ day: string; n: number }>(),
    db.prepare(`SELECT u.id, u.email, u.created_at, u.stripe_customer_id IS NOT NULL paying, u.plan, u.pro_waitlist_at IS NOT NULL waitlist, COALESCE(u.utm_source, CASE WHEN u.signup_ref_code IS NOT NULL THEN 'referral' END) source,
                  (SELECT COUNT(*) FROM regrets r WHERE r.user_id = u.id) regrets,
                  (SELECT MAX(created_at) FROM regrets r WHERE r.user_id = u.id) last_regret
                FROM users u ORDER BY u.created_at DESC LIMIT 50`).all<{ id: string; paying: number; email: string; created_at: string; plan: string; waitlist: number; source: string | null; regrets: number; last_regret: string | null }>(),
    db.prepare(`SELECT COALESCE(utm_source, CASE WHEN signup_ref_code IS NOT NULL THEN 'referral' ELSE 'direct' END) source, COUNT(*) n
                FROM users GROUP BY source ORDER BY n DESC LIMIT 10`).all<{ source: string; n: number }>(),
    db.prepare(`SELECT category, COUNT(*) n, SUM(amount_cents) cents FROM regrets GROUP BY category ORDER BY n DESC`).all<{ category: string; n: number; cents: number }>(),
  ]);

  // Site-wide spent and hypothetical worth today, counting every monthly subscription payment.
  const allRegrets = (await db.prepare('SELECT id, amount_cents, spent_on, category, note, repeat, ends_on FROM regrets').all<Parameters<typeof expand>[0][number]>()).results;
  const allAllocs = (await db.prepare('SELECT regret_id, asset, amount_cents, units FROM allocations').all<Parameters<typeof expand>[1][number]>()).results;
  const assets = [...new Set(allAllocs.map((a) => a.asset))];
  const from = allRegrets.filter((r) => r.repeat).map((r) => r.spent_on).sort()[0] ?? '9999-12-31';
  const { latest, closeAt } = await priceLookup(env, assets, from < '9999' ? from : new Date().toISOString().slice(0, 10));
  const pays = expand(allRegrets, allAllocs, closeAt);
  const spentCents = pays.reduce((s, p) => s + p.cents, 0);
  const waitlistRows = (await db.prepare("SELECT email, pro_waitlist_at joined, waitlist_batch batch FROM users WHERE pro_waitlist_at IS NOT NULL AND plan = 'free' ORDER BY pro_waitlist_at").all<{ email: string; joined: string; batch: string | null }>()).results;
  const batchRows = (await db.prepare('SELECT waitlist_batch name, COUNT(*) count, MIN(waitlist_batch_at) at FROM users WHERE waitlist_batch IS NOT NULL GROUP BY waitlist_batch ORDER BY at DESC').all<{ name: string; count: number; at: string }>()).results;
  const worthCents = Math.round(pays.reduce((s, p) => s + p.units * (latest(p.asset)?.close ?? 0) * 100, 0));

  // Fill in days with no signups so the chart has 30 even bars.
  const byDay = new Map(daily.results.map((d) => [d.day, d.n]));
  const days: { day: string; n: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    days.push({ day, n: byDay.get(day) ?? 0 });
  }

  const q = <T,>(sql: string) => db.prepare(sql).all<T>().then((r) => r.results);
  const [tapRows, viewRows, shareCounts, reqRows] = await Promise.all([
    q<{ channel: string; n: number; d7: number; done: number }>(`SELECT channel, COUNT(*) n, SUM(created_at >= datetime('now','-7 days')) d7, COALESCE(SUM(completed),0) done FROM share_taps GROUP BY channel ORDER BY n DESC`),
    q<{ kind: string; agent: string; n: number; d7: number }>(`SELECT kind, agent, COUNT(*) n, SUM(created_at >= datetime('now','-7 days')) d7 FROM share_views GROUP BY kind, agent ORDER BY n DESC`),
    one(`SELECT (SELECT COUNT(*) FROM shares) links, (SELECT COUNT(DISTINCT user_id) FROM share_taps) sharers,
                (SELECT COUNT(DISTINCT share_id) FROM share_views WHERE kind = 'preview') previewed,
                (SELECT COUNT(*) FROM users WHERE utm_source = 'share_card') signups`),
    q<{ symbol: string; name: string | null; n: number; last: string }>(`SELECT symbol, MAX(name) name, COUNT(*) n, MAX(created_at) last FROM stock_requests GROUP BY symbol ORDER BY n DESC, last DESC LIMIT 50`),
  ]);
  const sum = (rows: { n: number; d7: number }[]) => ({ n: rows.reduce((s, r) => s + r.n, 0), d7: rows.reduce((s, r) => s + (r.d7 ?? 0), 0) });
  const previews = viewRows.filter((r) => r.kind === 'preview'), visits = viewRows.filter((r) => r.kind === 'visit');

  const compedRows = await q<{ id: string; email: string; comped_at: string | null }>(`SELECT id, email, comped_at FROM users WHERE plan = 'pro' AND stripe_customer_id IS NULL ORDER BY comped_at DESC`);
  return {
    compedUsers: compedRows.map((r) => ({ id: r.id, email: r.email, since: r.comped_at })),
    stockRequests: reqRows,
    shares: {
      taps: sum(tapRows), links: n(shareCounts, 'links'), sharers: n(shareCounts, 'sharers'),
      previews: sum(previews), previewedLinks: n(shareCounts, 'previewed'), visits: sum(visits), signups: n(shareCounts, 'signups'),
      byChannel: tapRows.map((r) => ({ channel: r.channel, n: r.n, completed: r.done })),
      previewsBy: previews.map((r) => ({ agent: r.agent, n: r.n })),
    },
    users: { total: n(total), last24h: n(d1), last7d: n(d7), last30d: n(d30), activated: n(activated) },
    regrets: { total: n(rTotal), totalCents: spentCents, worthCents, last7d: n(r7) },
    active: { last7d: n(active7), last30d: n(active30) },
    plans: { pro: n(pro), comped: n(comped), waitlist: n(waitlist) },
    waitlistEmails: waitlistRows,
    waitlistBatches: batchRows,
    signupsByDay: days,
    recent: recent.results.map((r) => ({ id: r.id, paying: !!r.paying, email: r.email, createdAt: r.created_at, plan: r.plan, source: r.source, regrets: r.regrets, lastRegret: r.last_regret, waitlist: !!r.waitlist })),
    sources: sources.results,
    categories: categories.results.map((c) => ({ category: c.category, n: c.n, cents: c.cents })),
  };
}
