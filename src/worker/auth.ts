import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { isDev, type Env } from './env';

const SESSION_COOKIE = 'rf_session';
const SESSION_DAYS = 60;
const LOGIN_TOKEN_MINUTES = 20;

export const randomToken = (bytes = 32) => {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;

export type Attribution = { utm_source?: string; utm_medium?: string; utm_campaign?: string; ref_code?: string };

export function cleanAttribution(raw: unknown): Attribution {
  const out: Attribution = {};
  if (raw && typeof raw === 'object') {
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'ref_code'] as const) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === 'string' && v) out[k] = v.slice(0, 64);
    }
  }
  return out;
}

export async function createLoginToken(env: Env, email: string, attribution: Attribution = {}) {
  const token = randomToken();
  await env.DB.prepare('INSERT INTO login_tokens (token_hash, email, attribution, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), email, JSON.stringify(attribution), Date.now() + LOGIN_TOKEN_MINUTES * 60000).run();
  return token;
}

export async function sendLoginEmail(env: Env, email: string, link: string) {
  if (!env.RESEND_API_KEY) {
    if (isDev(env)) { console.log(`\n[dev] Login link for ${email}:\n${link}\n`); return; }
    throw new Error('RESEND_API_KEY is not set');
  }
  const html = `
    <div style="font-family:Inter,system-ui,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#0B0D0E">
      <div style="font-weight:800;font-size:18px">RegretFolio</div>
      <p style="font-size:15px;line-height:1.5">Tap the button to sign in. The link works once and expires in ${LOGIN_TOKEN_MINUTES} minutes.</p>
      <p><a href="${link}" style="display:inline-block;background:#087F50;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:24px">Sign in to RegretFolio</a></p>
      <p style="font-size:12px;color:#5B6268">If you didn't ask for this, you can ignore this email.</p>
    </div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject: 'Your RegretFolio sign-in link', html,
      text: `Sign in to RegretFolio: ${link}\n\nThe link works once and expires in ${LOGIN_TOKEN_MINUTES} minutes.` })
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

// Consume a login token; returns the user (creating it on first sign-in).
export async function consumeLoginToken(env: Env, token: string) {
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT email, attribution, expires_at, used FROM login_tokens WHERE token_hash = ?')
    .bind(hash).first<{ email: string; attribution: string | null; expires_at: number; used: number }>();
  if (!row || row.used || row.expires_at < Date.now()) return null;
  await env.DB.prepare('UPDATE login_tokens SET used = 1 WHERE token_hash = ?').bind(hash).run();
  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(row.email).first<{ id: string }>();
  if (existing) return { userId: existing.id, isNew: false, attribution: {} as Attribution };
  const id = crypto.randomUUID();
  const a = cleanAttribution(JSON.parse(row.attribution ?? '{}'));
  await env.DB.prepare(
    'INSERT INTO users (id, email, referral_code, signup_ref_code, utm_source, utm_medium, utm_campaign) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, row.email, randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, 'x').slice(0, 6),
    a.ref_code ?? null, a.utm_source ?? null, a.utm_medium ?? null, a.utm_campaign ?? null).run();
  return { userId: id, isNew: true, attribution: a };
}

export async function startSession(c: Context<{ Bindings: Env; Variables: any }>, userId: string) {
  const sid = randomToken();
  const expires = Date.now() + SESSION_DAYS * 86400000;
  await c.env.DB.prepare('INSERT INTO sessions (id_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(sid), userId, expires).run();
  setCookie(c, SESSION_COOKIE, sid, {
    httpOnly: true, secure: !isDev(c.env), sameSite: 'Lax', path: '/', maxAge: SESSION_DAYS * 86400
  });
}

export async function currentUserId(c: Context<{ Bindings: Env; Variables: any }>) {
  const sid = getCookie(c, SESSION_COOKIE);
  if (!sid) return null;
  const row = await c.env.DB.prepare('SELECT user_id, expires_at FROM sessions WHERE id_hash = ?')
    .bind(await sha256(sid)).first<{ user_id: string; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) return null;
  return row.user_id;
}

export async function endSession(c: Context<{ Bindings: Env; Variables: any }>) {
  const sid = getCookie(c, SESSION_COOKIE);
  if (sid) await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha256(sid)).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}
