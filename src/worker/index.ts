import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { ASSET_IDS, CATEGORIES, PRO_REPEATS, REPEATS, type AssetId, type Mix, type Repeat } from '../shared';
import { CLIENT_EVENTS, countBucket, track } from './analytics';
import {
  cleanAttribution, consumeLoginToken, sha256, createLoginToken, currentUserId, endSession, normalizeEmail, sendLoginEmail, startSession, validEmail
} from './auth';
import { adminStats, isAdminEmail } from './admin';
import { addToSegment, removeFromSegment, segmentId, WAITLIST_SEGMENT } from './resend';
import { addDays, isDay, today } from './dates';
import { isDev, type Env } from './env';
import { dashboard, expand, listRegrets, priceLookup, RANGES } from './portfolio';
import { closeOnOrBefore, ensureCoverage, refreshAll } from './prices';
import { checkAlerts, createAlert, hasProAccess, listAlerts } from './alerts';
import { decodeImage, decodePng, newShareId, SHARE_CHANNELS, SHARE_ID, sharePage } from './share';
import { adminQueue, myFeatured, publishItem, reviewItem, runSchedule, saveSettings, submitFeatured, withdrawFeatured } from './social';
import { searchTickers } from './search';

type Vars = { userId: string; viewingAs?: boolean };
const VIEW_COOKIE = 'rf_view_as';
const app = new Hono<{ Bindings: Env; Variables: Vars }>().basePath('/api');

const EARLIEST_DAY = '2018-01-01';

// Basic CSRF protection: state-changing requests must come from our own origin as JSON.
app.use('*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const origin = c.req.header('Origin');
    const host = new URL(c.req.url).host;
    if (origin && new URL(origin).host !== host) return c.json({ error: 'Bad origin' }, 403);
    if (c.req.method !== 'DELETE' && !c.req.header('Content-Type')?.includes('application/json'))
      return c.json({ error: 'Expected JSON' }, 415);
  }
  await next();
});

// ---------- Auth ----------

app.post('/auth/request', async (c) => {
  const body = await c.req.json<{ email?: string; attribution?: unknown }>().catch(() => ({} as { email?: string; attribution?: unknown }));
  const email = normalizeEmail(body.email ?? '');
  if (!validEmail(email)) return c.json({ error: 'Enter a valid email address.' }, 400);
  const recent = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND expires_at > ?')
    .bind(email, Date.now() + 10 * 60000).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 3) return c.json({ error: 'Too many sign-in emails. Try again in a few minutes.' }, 429);
  const token = await createLoginToken(c.env, email, cleanAttribution(body.attribution));
  const base = isDev(c.env) ? new URL(c.req.url).origin : c.env.APP_URL;
  const link = `${base}/api/auth/verify?token=${encodeURIComponent(token)}`;
  try { await sendLoginEmail(c.env, email, link); }
  catch (e) {
    console.error(e);
    // A failed send shouldn't count toward the rate limit.
    await c.env.DB.prepare('DELETE FROM login_tokens WHERE token_hash = ?').bind(await sha256(token)).run();
    return c.json({ error: "We couldn't send the email. Try again shortly." }, 502);
  }
  return c.json({ ok: true, ...(isDev(c.env) && !c.env.RESEND_API_KEY ? { devLink: link } : {}) });
});

app.get('/auth/verify', async (c) => {
  const token = c.req.query('token') ?? '';
  const result = token ? await consumeLoginToken(c.env, token) : null;
  if (!result) return c.redirect('/login?error=expired');
  await startSession(c, result.userId);
  if (result.isNew) {
    const a = result.attribution;
    c.executionCtx.waitUntil(track(c.env, result.userId, 'signup_completed',
      { method: 'magic_link', ref_code: a.ref_code, utm_source: a.utm_source, utm_campaign: a.utm_campaign },
      { plan: 'free', signup_month: today().slice(0, 7) }));
  }
  return c.redirect('/');
});

// Client-side analytics events, forwarded server-side so no third-party script or cookie is needed.
app.post('/track', async (c) => {
  const body = await c.req.json<{ event?: string; props?: Record<string, unknown>; anonId?: string }>().catch(() => ({} as never));
  const event = String(body.event ?? '');
  if (!CLIENT_EVENTS.has(event)) return c.json({ ok: false }, 400);
  const userId = await currentUserId(c);
  const anon = typeof body.anonId === 'string' && /^[a-z0-9-]{8,40}$/i.test(body.anonId) ? `anon-${body.anonId}` : null;
  const id = userId ?? anon;
  if (id) c.executionCtx.waitUntil(track(c.env, id, event, body.props));
  return c.json({ ok: true });
});

app.post('/auth/logout', async (c) => { await endSession(c); return c.json({ ok: true }); });

// Public share images (no sign-in): the card itself and the 1200x630 link preview.
app.get('/share/:id/:kind', async (c) => {
  const id = c.req.param('id'), kind = c.req.param('kind');
  if (!SHARE_ID.test(id) || (kind !== 'og.png' && kind !== 'card.png')) return c.json({ error: 'Not found' }, 404);
  const col = kind === 'og.png' ? 'og_png' : 'card_png';
  const row = await c.env.DB.prepare(`SELECT ${col} AS png FROM shares WHERE id = ?`).bind(id).first<{ png: ArrayBuffer | number[] }>();
  if (!row) return c.json({ error: 'Not found' }, 404);
  const bytes = row.png instanceof ArrayBuffer ? new Uint8Array(row.png) : new Uint8Array(row.png);
  return new Response(bytes, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' } });
});

// Public JPEG of an approved featured receipt (Meta fetches it by URL when posting).
app.get('/featured/:id/card.jpg', async (c) => {
  const id = c.req.param('id');
  if (!SHARE_ID.test(id)) return c.json({ error: 'Not found' }, 404);
  const row = await c.env.DB.prepare("SELECT card_jpg FROM featured_posts WHERE share_id = ? AND status IN ('approved','posting','posted','failed')")
    .bind(id).first<{ card_jpg: ArrayBuffer | number[] }>();
  if (!row) return c.json({ error: 'Not found' }, 404);
  const bytes = row.card_jpg instanceof ArrayBuffer ? new Uint8Array(row.card_jpg) : new Uint8Array(row.card_jpg);
  return new Response(bytes, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } });
});

// Owner "View as": stop viewing (uses the owner's own session, so it works while viewing).
app.post('/admin/view-as/stop', async (c) => {
  deleteCookie(c, VIEW_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// Everything below needs a signed-in user.
app.use('*', async (c, next) => {
  const userId = await currentUserId(c);
  if (!userId) return c.json({ error: 'Not signed in' }, 401);
  c.set('userId', userId);
  // Owner viewing someone's account: act as them, read-only.
  const target = getCookie(c, VIEW_COOKIE);
  if (target && target !== userId) {
    const admin = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(userId).first<{ email: string }>();
    const exists = await c.env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(target).first();
    if (admin && exists && (await isAdminEmail(c.env, admin.email))) {
      if (c.req.method !== 'GET' && c.req.method !== 'HEAD')
        return c.json({ error: "You're viewing someone else's account (read-only). Exit to make changes." }, 403);
      c.set('userId', target); c.set('viewingAs', true);
    } else deleteCookie(c, VIEW_COOKIE, { path: '/' });
  }
  await next();
});

// ---------- Owner admin ----------

app.get('/admin/stats', async (c) => {
  const u = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(c.get('userId')).first<{ email: string }>();
  if (!(await isAdminEmail(c.env, u?.email))) return c.json({ error: 'Not found' }, 404);
  c.header('Cache-Control', 'no-store');
  return c.json(await adminStats(c.env));
});

// Comp a user to Pro for free (no Stripe), or take it back.
app.post('/admin/comp', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  const b = await c.req.json<{ userId?: string; comp?: boolean }>().catch(() => ({} as { userId?: string; comp?: boolean }));
  const u = await c.env.DB.prepare('SELECT id, plan, stripe_customer_id FROM users WHERE id = ?').bind(String(b.userId ?? '')).first<{ id: string; plan: string; stripe_customer_id: string | null }>();
  if (!u) return c.json({ error: 'No such user.' }, 404);
  if (u.stripe_customer_id) return c.json({ error: 'This user pays through Stripe. Manage them there.' }, 400);
  if (b.comp) {
    await c.env.DB.prepare("UPDATE users SET plan = 'pro', comped_at = datetime('now') WHERE id = ?").bind(u.id).run();
    if (u.plan === 'free') c.executionCtx.waitUntil(track(c.env, u.id, 'subscription_started', { is_comp: true }));
  } else {
    await c.env.DB.prepare("UPDATE users SET plan = 'free', comped_at = NULL WHERE id = ?").bind(u.id).run();
  }
  return c.json({ ok: true });
});

// Start viewing a user's account read-only. Every start is logged in admin_views.
app.post('/admin/view-as', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  const { userId } = await c.req.json<{ userId?: string }>().catch(() => ({} as { userId?: string }));
  const t = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(String(userId ?? '')).first<{ id: string }>();
  if (!t) return c.json({ error: 'No such user.' }, 404);
  await c.env.DB.prepare('INSERT INTO admin_views (admin_id, target_id) VALUES (?, ?)').bind(c.get('userId'), t.id).run();
  setCookie(c, VIEW_COOKIE, t.id, { httpOnly: true, secure: !isDev(c.env), sameSite: 'Lax', path: '/', maxAge: 2 * 3600 });
  return c.json({ ok: true });
});

async function requireAdmin(c: Context<{ Bindings: Env; Variables: any }>) {
  const u = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(c.get('userId')).first<{ email: string }>();
  return isAdminEmail(c.env, u?.email);
}

// Put every waitlisted free user into the Resend "Pro waitlist" segment.
app.post('/admin/waitlist/sync', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  const rows = (await c.env.DB.prepare("SELECT email FROM users WHERE pro_waitlist_at IS NOT NULL AND plan = 'free'").all<{ email: string }>()).results;
  try {
    const seg = await segmentId(c.env, WAITLIST_SEGMENT);
    for (const r of rows) await addToSegment(c.env, r.email, seg);
    return c.json({ ok: true, synced: rows.length, segment: WAITLIST_SEGMENT });
  } catch (e) { console.error(e); return c.json({ error: resendHint(e) }, 502); }
});

// Take the next N waitlisted users (oldest first, never batched before) and put them
// in a new Resend segment, so a Broadcast can go to just that batch.
app.post('/admin/waitlist/batch', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  const { size } = await c.req.json<{ size?: number }>().catch(() => ({ size: 20 }));
  const n = Math.min(500, Math.max(1, Math.floor(Number(size) || 20)));
  const rows = (await c.env.DB.prepare(
    "SELECT id, email FROM users WHERE pro_waitlist_at IS NOT NULL AND plan = 'free' AND waitlist_batch IS NULL ORDER BY pro_waitlist_at LIMIT ?"
  ).bind(n).all<{ id: string; email: string }>()).results;
  if (!rows.length) return c.json({ error: 'Everyone on the waitlist is already in a batch.' }, 400);
  const k = ((await c.env.DB.prepare('SELECT COUNT(DISTINCT waitlist_batch) n FROM users WHERE waitlist_batch IS NOT NULL').first<{ n: number }>())?.n ?? 0) + 1;
  const name = `Waitlist batch ${k} (${today()}, ${rows.length})`;
  try {
    const seg = await segmentId(c.env, name);
    const done: string[] = [];
    for (const r of rows) { await addToSegment(c.env, r.email, seg); done.push(r.id); }
    await c.env.DB.batch(done.map((id) => c.env.DB.prepare("UPDATE users SET waitlist_batch = ?, waitlist_batch_at = datetime('now') WHERE id = ?").bind(name, id)));
    return c.json({ ok: true, segment: name, count: done.length });
  } catch (e) { console.error(e); return c.json({ error: resendHint(e) }, 502); }
});

function resendHint(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/401|403|restricted|permission/i.test(msg)) return 'Resend refused: the API key needs "Full access" (a Sending-only key can\'t manage contacts).';
  return `Resend error: ${msg.slice(0, 200)}`;
}

// ---------- Account ----------

function parseMix(raw: unknown): Mix | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > ASSET_IDS.length) return null;
  const seen = new Set<string>();
  const mix: Mix = [];
  for (const m of raw) {
    if (!m || !ASSET_IDS.includes(m.asset) || seen.has(m.asset)) return null;
    const pct = Number(m.pct);
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) return null;
    seen.add(m.asset); mix.push({ asset: m.asset as AssetId, pct });
  }
  return mix.reduce((s, m) => s + m.pct, 0) === 100 ? mix : null;
}

app.get('/me', async (c) => {
  const u = await c.env.DB.prepare('SELECT email, usual_mix, theme, plan, pro_waitlist_at FROM users WHERE id = ?')
    .bind(c.get('userId')).first<{ email: string; usual_mix: string; theme: string; plan: string; pro_waitlist_at: string | null }>();
  if (!u) return c.json({ error: 'Not signed in' }, 401);
  return c.json({ email: u.email, usualMix: JSON.parse(u.usual_mix), theme: u.theme, plan: u.plan, isAdmin: (await isAdminEmail(c.env, u.email)) || undefined, proWaitlist: !!u.pro_waitlist_at, proAccess: (await hasProAccess(c.env, c.get('userId'))) || undefined, viewingAs: c.get('viewingAs') || undefined });
});

app.post('/me/waitlist', async (c) => {
  const body = await c.req.json<{ join?: boolean }>().catch(() => ({} as { join?: boolean }));
  const join = body.join !== false;
  await c.env.DB.prepare(join
    ? "UPDATE users SET pro_waitlist_at = COALESCE(pro_waitlist_at, datetime('now')) WHERE id = ?"
    : 'UPDATE users SET pro_waitlist_at = NULL WHERE id = ?').bind(c.get('userId')).run();
  c.executionCtx.waitUntil(track(c.env, c.get('userId'), join ? 'pro_waitlist_joined' : 'pro_waitlist_left', { source: 'app' }));
  // Mirror into the Resend "Pro waitlist" segment (best effort; admin can re-sync).
  const u = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(c.get('userId')).first<{ email: string }>();
  if (u && c.env.RESEND_API_KEY) c.executionCtx.waitUntil((async () => {
    try {
      const seg = await segmentId(c.env, WAITLIST_SEGMENT);
      if (join) await addToSegment(c.env, u.email, seg); else await removeFromSegment(c.env, u.email, seg);
    } catch (e) { console.error('resend waitlist sync', e); }
  })());
  return c.json({ ok: true, waitlist: join });
});

app.patch('/me', async (c) => {
  const body = await c.req.json<{ usualMix?: unknown; theme?: string }>();
  if (body.usualMix !== undefined) {
    const mix = parseMix(body.usualMix);
    if (!mix) return c.json({ error: 'The split must add up to 100%.' }, 400);
    await c.env.DB.prepare('UPDATE users SET usual_mix = ? WHERE id = ?').bind(JSON.stringify(mix), c.get('userId')).run();
  }
  if (body.theme !== undefined) {
    if (!['light', 'dark', 'system'].includes(body.theme)) return c.json({ error: 'Bad theme' }, 400);
    await c.env.DB.prepare('UPDATE users SET theme = ? WHERE id = ?').bind(body.theme, c.get('userId')).run();
  }
  return c.json({ ok: true });
});

app.delete('/me', async (c) => {
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(c.get('userId')).run();
  await endSession(c);
  return c.json({ ok: true });
});

// ---------- Regrets ----------

app.get('/dashboard', async (c) => {
  const range = c.req.query('range') ?? '1Y';
  if (!(range in RANGES)) return c.json({ error: 'Bad range' }, 400);
  return c.json(await dashboard(c.env, c.get('userId'), range));
});

app.get('/regrets', async (c) => c.json(await listRegrets(c.env, c.get('userId'))));

type RegretInput = { amountCents?: number; spentOn?: string; category?: string; note?: string; mix?: unknown; saveMix?: boolean; repeat?: string | null; endsOn?: string | null };

function validateRegret(b: RegretInput) {
  const amount = Number(b.amountCents);
  if (!Number.isInteger(amount) || amount < 1 || amount > 100_000_000) return { error: 'Enter an amount between $0.01 and $1,000,000.' };
  const spentOn = b.spentOn ?? today();
  if (!isDay(spentOn) || spentOn > today() || spentOn < EARLIEST_DAY) return { error: `Pick a date between Jan 1, 2018 and today.` };
  const mix = parseMix(b.mix);
  if (!mix) return { error: 'The split must add up to 100%.' };
  const repeat = REPEATS.includes(b.repeat as Repeat) ? b.repeat as Repeat : null;
  const endsOn = repeat && b.endsOn ? b.endsOn : null;
  if (endsOn && (!isDay(endsOn) || endsOn < spentOn || endsOn > today())) return { error: 'The end date must be between the start date and today.' };
  return { amount, spentOn, mix, repeat, endsOn };
}

// Price each slice of the split at that day's close.
async function priceAllocations(env: Env, amount: number, spentOn: string, mix: Mix) {
  let left = amount;
  const out = [];
  for (let i = 0; i < mix.length; i++) {
    const m = mix[i];
    const cents = i === mix.length - 1 ? left : Math.round((amount * m.pct) / 100);
    left -= cents;
    const p = await closeOnOrBefore(env, m.asset, spentOn);
    if (!p) throw new Error(`No price data for ${m.asset} on ${spentOn}`);
    out.push({ asset: m.asset, cents, priceDay: p.day, price: p.close, units: cents / 100 / p.close });
  }
  return out;
}

async function latestClose(env: Env, asset: AssetId) {
  await ensureCoverage(env, asset, addDays(today(), -10), today());
  return env.DB.prepare('SELECT close FROM prices WHERE asset = ? ORDER BY day DESC LIMIT 1').bind(asset).first<{ close: number }>();
}

app.post('/preview', async (c) => {
  const v = validateRegret(await c.req.json<RegretInput>());
  if ('error' in v) return c.json({ error: v.error }, 400);
  try {
    const allocs = await priceAllocations(c.env, v.amount, v.spentOn, v.mix);
    if (v.repeat) {
      // Every monthly payment buys at that month's close.
      const assets = v.mix.map((m) => m.asset);
      await Promise.all(assets.map((a) => ensureCoverage(c.env, a, addDays(v.spentOn, -10), today())));
      const { latest, closeAt } = await priceLookup(c.env, assets, v.spentOn);
      const regret = { id: 'p', amount_cents: v.amount, spent_on: v.spentOn, category: '', note: '', repeat: v.repeat, ends_on: v.endsOn };
      const pays = expand([regret], allocs.map((a) => ({ regret_id: 'p', asset: a.asset, amount_cents: a.cents, units: a.units })), closeAt);
      const worth = pays.reduce((s, p) => s + p.units * (latest(p.asset)?.close ?? 0) * 100, 0);
      return c.json({ worthCents: Math.round(worth), spentCents: pays.reduce((s, p) => s + p.cents, 0) });
    }
    let worth = 0;
    for (const a of allocs) worth += a.units * ((await latestClose(c.env, a.asset))?.close ?? a.price) * 100;
    return c.json({ worthCents: Math.round(worth), spentCents: v.amount });
  } catch (e) {
    console.error(e);
    return c.json({ error: "Prices aren't available for that date yet." }, 502);
  }
});

app.post('/regrets', async (c) => {
  const body = await c.req.json<RegretInput>();
  const v = validateRegret(body);
  if ('error' in v) return c.json({ error: v.error }, 400);
  if (v.repeat && PRO_REPEATS.includes(v.repeat) && !(await hasProAccess(c.env, c.get('userId'))))
    return c.json({ error: 'Daily and weekly habits are a Pro feature. Join the waitlist on the Pro page.' }, 403);
  const category = CATEGORIES.includes(body.category as (typeof CATEGORIES)[number]) ? body.category! : 'Other';
  const note = String(body.note ?? '').trim().slice(0, 120);
  let allocs;
  try { allocs = await priceAllocations(c.env, v.amount, v.spentOn, v.mix); }
  catch (e) { console.error(e); return c.json({ error: "Prices aren't available for that date yet. Try again later." }, 502); }
  const id = crypto.randomUUID();
  const userId = c.get('userId');
  const stmts = [
    c.env.DB.prepare('INSERT INTO regrets (id, user_id, amount_cents, spent_on, category, note, repeat, ends_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, userId, v.amount, v.spentOn, category, note, v.repeat, v.endsOn),
    ...allocs.map((a) => c.env.DB.prepare(
      'INSERT INTO allocations (regret_id, asset, amount_cents, price_date, price, units) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, a.asset, a.cents, a.priceDay, a.price, a.units))
  ];
  if (body.saveMix) stmts.push(c.env.DB.prepare('UPDATE users SET usual_mix = ? WHERE id = ?').bind(JSON.stringify(v.mix), userId));
  await c.env.DB.batch(stmts);
  const n = (await c.env.DB.prepare('SELECT COUNT(*) AS n FROM regrets WHERE user_id = ?').bind(userId).first<{ n: number }>())?.n ?? 1;
  c.executionCtx.waitUntil(track(c.env, userId, 'regret_logged', {
    asset_tickers: v.mix.map((m) => m.asset), asset_count: v.mix.length,
    category_id: category.toLowerCase().replace(/[^a-z]+/g, '_'), is_backdated: v.spentOn < today(),
    is_first: n === 1, regret_count_bucket: countBucket(n)
  }));
  // Warm the cache up to today so the dashboard can value it right away.
  await Promise.all(v.mix.map((m) => ensureCoverage(c.env, m.asset, v.spentOn, today()).catch(() => {})));
  return c.json({ id }, 201);
});

// One regret with its split, for the edit form.
app.get('/regrets/:id', async (c) => {
  const r = await c.env.DB.prepare('SELECT id, amount_cents, spent_on, category, note, repeat, ends_on FROM regrets WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), c.get('userId')).first<{ id: string; amount_cents: number; spent_on: string; category: string; note: string; repeat: string | null; ends_on: string | null }>();
  if (!r) return c.json({ error: 'Not found' }, 404);
  const allocs = (await c.env.DB.prepare('SELECT asset, amount_cents FROM allocations WHERE regret_id = ? ORDER BY amount_cents DESC').bind(r.id).all<{ asset: AssetId; amount_cents: number }>()).results;
  // Turn stored cents back into whole percentages that add up to 100.
  const mix = allocs.map((a) => ({ asset: a.asset, pct: Math.round((a.amount_cents / r.amount_cents) * 100) }));
  if (mix.length) mix[0].pct += 100 - mix.reduce((s, m) => s + m.pct, 0);
  return c.json({ id: r.id, amountCents: r.amount_cents, spentOn: r.spent_on, category: r.category, note: r.note, repeat: r.repeat, endsOn: r.ends_on, mix: mix.filter((m) => m.pct > 0) });
});

// Edit a regret: replaces its details and split, re-priced on its date.
app.put('/regrets/:id', async (c) => {
  const id = c.req.param('id'), userId = c.get('userId');
  const owned = await c.env.DB.prepare('SELECT id FROM regrets WHERE id = ? AND user_id = ?').bind(id, userId).first();
  if (!owned) return c.json({ error: 'Not found' }, 404);
  const body = await c.req.json<RegretInput>();
  const v = validateRegret(body);
  if ('error' in v) return c.json({ error: v.error }, 400);
  if (v.repeat && PRO_REPEATS.includes(v.repeat) && !(await hasProAccess(c.env, c.get('userId'))))
    return c.json({ error: 'Daily and weekly habits are a Pro feature. Join the waitlist on the Pro page.' }, 403);
  const category = CATEGORIES.includes(body.category as (typeof CATEGORIES)[number]) ? body.category! : 'Other';
  const note = String(body.note ?? '').trim().slice(0, 120);
  let allocs;
  try { allocs = await priceAllocations(c.env, v.amount, v.spentOn, v.mix); }
  catch (e) { console.error(e); return c.json({ error: "Prices aren't available for that date yet. Try again later." }, 502); }
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE regrets SET amount_cents = ?, spent_on = ?, category = ?, note = ?, repeat = ?, ends_on = ? WHERE id = ? AND user_id = ?')
      .bind(v.amount, v.spentOn, category, note, v.repeat, v.endsOn, id, userId),
    c.env.DB.prepare('DELETE FROM allocations WHERE regret_id = ?').bind(id),
    ...allocs.map((a) => c.env.DB.prepare(
      'INSERT INTO allocations (regret_id, asset, amount_cents, price_date, price, units) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, a.asset, a.cents, a.priceDay, a.price, a.units)),
  ]);
  c.executionCtx.waitUntil(track(c.env, userId, 'regret_edited', { asset_tickers: v.mix.map((m) => m.asset), asset_count: v.mix.length, is_backdated: v.spentOn < today() }));
  await Promise.all(v.mix.map((m) => ensureCoverage(c.env, m.asset, v.spentOn, today()).catch(() => {})));
  return c.json({ ok: true });
});

// Save a receipt image and return a public share link with its own preview image.
app.post('/share', async (c) => {
  const body = await c.req.json<{ card?: string; og?: string; worthCents?: number }>().catch(() => ({} as never));
  const card = decodePng(body.card), og = decodePng(body.og);
  if (!card || !og) return c.json({ error: 'Bad image.' }, 400);
  const uid = c.get('userId');
  const n = (await c.env.DB.prepare("SELECT COUNT(*) n FROM shares WHERE user_id = ? AND created_at > datetime('now', '-1 day')").bind(uid).first<{ n: number }>())?.n ?? 0;
  if (n >= 30) return c.json({ error: 'Too many shares today. Try again tomorrow.' }, 429);
  const id = newShareId();
  const worth = Math.max(0, Math.round(Number(body.worthCents) || 0));
  await c.env.DB.prepare('INSERT INTO shares (id, user_id, worth_cents, card_png, og_png) VALUES (?, ?, ?, ?, ?)')
    .bind(id, uid, worth, card, og).run();
  const base = isDev(c.env) ? new URL(c.req.url).origin : c.env.APP_URL;
  return c.json({ id, url: `${base}/r/${id}` });
});

// Count a share button tap. completed=true only when the phone's share sheet confirmed it.
app.post('/share/tap', async (c) => {
  const b = await c.req.json<{ channel?: string; shareId?: string; completed?: boolean }>().catch(() => ({} as never));
  if (!SHARE_CHANNELS.includes(String(b.channel))) return c.json({ error: 'Bad channel' }, 400);
  const shareId = typeof b.shareId === 'string' && SHARE_ID.test(b.shareId) ? b.shareId : null;
  await c.env.DB.prepare('INSERT INTO share_taps (user_id, share_id, channel, completed) VALUES (?, ?, ?, ?)')
    .bind(c.get('userId'), shareId, b.channel, b.completed ? 1 : null).run();
  return c.json({ ok: true });
});

// Ticker autocomplete (signed-in only, cached, lightly rate-limited per user).
const searchHits = new Map<string, { n: number; at: number }>();
app.get('/search/tickers', async (c) => {
  const uid = c.get('userId'), now = Date.now();
  const h = searchHits.get(uid);
  if (h && now - h.at < 60_000) { if (++h.n > 60) return c.json({ error: 'Slow down a little.' }, 429); }
  else searchHits.set(uid, { n: 1, at: now });
  try { return c.json(await searchTickers(c.env, c.req.query('q') ?? '')); }
  catch (e) { console.error(e); return c.json([], 200); }
});

// "Request a stock": one row per user per symbol.
app.post('/requests/stock', async (c) => {
  const b = await c.req.json<{ symbol?: string; name?: string; kind?: string }>().catch(() => ({} as never));
  const symbol = String(b.symbol ?? '').trim().replace(/^\$/, '').replace(/\s+/g, ' ').toUpperCase().slice(0, 40);
  if (!symbol || !/^[A-Z0-9 .&'-]+$/.test(symbol)) return c.json({ error: 'Enter a ticker or name.' }, 400);
  const uid = c.get('userId');
  const n = (await c.env.DB.prepare("SELECT COUNT(*) n FROM stock_requests WHERE user_id = ? AND created_at > datetime('now','-1 day')").bind(uid).first<{ n: number }>())?.n ?? 0;
  if (n >= 20) return c.json({ error: 'That\'s plenty for today. Thanks!' }, 429);
  const dup = await c.env.DB.prepare('SELECT 1 FROM stock_requests WHERE user_id = ? AND symbol = ?').bind(uid, symbol).first();
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) || null : null;
  const kind = ['stock', 'etf', 'fund', 'crypto'].includes(String(b.kind)) ? String(b.kind) : null;
  if (!dup) await c.env.DB.prepare('INSERT INTO stock_requests (user_id, symbol, name, kind) VALUES (?, ?, ?, ?)').bind(uid, symbol, name, kind).run();
  else if (name) await c.env.DB.prepare('UPDATE stock_requests SET name = COALESCE(name, ?), kind = COALESCE(kind, ?) WHERE user_id = ? AND symbol = ?').bind(name, kind, uid, symbol).run();
  return c.json({ ok: true });
});

// ---------- Milestone alerts (Pro) ----------

app.get('/alerts', async (c) => c.json(await listAlerts(c.env, c.get('userId'))));

app.post('/alerts', async (c) => {
  const uid = c.get('userId');
  if (!(await hasProAccess(c.env, uid))) return c.json({ error: 'Milestone alerts are a Pro feature.' }, 403);
  const b = await c.req.json<{ regretId?: string | null; thresholdCents?: number }>().catch(() => ({} as never));
  const t = Math.round(Number(b.thresholdCents));
  if (!Number.isFinite(t) || t < 100 || t > 1_000_000_000) return c.json({ error: 'Enter an amount between $1 and $10,000,000.' }, 400);
  const r = await createAlert(c.env, uid, typeof b.regretId === 'string' ? b.regretId : null, t);
  return 'error' in r ? c.json(r, 400) : c.json(r, 201);
});

app.delete('/alerts/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM alerts WHERE id = ? AND user_id = ?').bind(c.req.param('id'), c.get('userId')).run();
  return c.json({ ok: true });
});

// ---------- Featured receipts (opt-in, posted on RegretFolio's own social accounts) ----------

app.get('/featured/mine', async (c) => c.json({ featured: await myFeatured(c.env, c.get('userId')) }));

app.post('/share/:id/feature', async (c) => {
  const id = c.req.param('id');
  if (!SHARE_ID.test(id)) return c.json({ error: 'Not found' }, 404);
  const b = await c.req.json<{ jpg?: string }>().catch(() => ({} as never));
  const jpg = decodeImage(b.jpg, 'jpeg');
  if (!jpg) return c.json({ error: 'Bad image.' }, 400);
  const r = await submitFeatured(c.env, c.get('userId'), id, jpg);
  return 'error' in r ? c.json(r, 400) : c.json(r);
});

app.delete('/featured/mine', async (c) => c.json(await withdrawFeatured(c.env, c.get('userId'))));

app.get('/admin/social', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  c.header('Cache-Control', 'no-store');
  return c.json(await adminQueue(c.env));
});

app.post('/admin/social/settings', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  return c.json(await saveSettings(c.env, await c.req.json().catch(() => ({}))));
});

app.post('/admin/social/:id', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  const r = await reviewItem(c.env, Number(c.req.param('id')), await c.req.json().catch(() => ({})));
  return 'error' in r ? c.json(r, 400) : c.json(r);
});

// Owner pressed "Post now": posts this one item right away, ignoring the schedule.
app.post('/admin/social/:id/post', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  const r = await publishItem(c.env, Number(c.req.param('id')));
  return c.json(r, r.error ? 400 : 200);
});

// Owner: run the milestone check now instead of waiting for the daily cron.
app.post('/admin/alerts/run', async (c) => {
  if (!(await requireAdmin(c))) return c.json({ error: 'Not found' }, 404);
  return c.json(await checkAlerts(c.env));
});

app.delete('/regrets/:id', async (c) => {
  const r = await c.env.DB.prepare('DELETE FROM regrets WHERE id = ? AND user_id = ?').bind(c.req.param('id'), c.get('userId')).run();
  if (!r.meta.changes) return c.json({ error: 'Not found' }, 404);
  c.executionCtx.waitUntil(track(c.env, c.get('userId'), 'regret_deleted'));
  return c.json({ ok: true });
});

app.onError((err, c) => { console.error(err); return c.json({ error: 'Something went wrong.' }, 500); });

const HOURLY = '0 * * * *';

export default {
  fetch(req, env, ctx) {
    const m = new URL(req.url).pathname.match(/^\/r\/([^/]+)\/?$/);
    if (m && req.method === 'GET') return sharePage(req, env, m[1], ctx);
    return app.fetch(req, env, ctx);
  },
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    // Hourly: post the next approved featured receipt if this is a posting hour.
    if (event.cron === HOURLY) { ctx.waitUntil(runSchedule(env).then((r) => console.log('social', JSON.stringify(r))).catch(console.error)); return; }
    // Refresh prices first, then check milestone alerts against the new closes.
    ctx.waitUntil(refreshAll(env).catch(console.error).then(() => checkAlerts(env)).catch(console.error));
    // Clean up expired login tokens and sessions.
    ctx.waitUntil(env.DB.batch([
      env.DB.prepare('DELETE FROM login_tokens WHERE expires_at < ?').bind(Date.now()),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now())
    ]));
  }
} satisfies ExportedHandler<Env>;
