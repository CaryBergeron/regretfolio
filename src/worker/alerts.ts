import type { Alert } from '../shared';
import { ASSETS } from '../shared';
import { isAdminEmail } from './admin';
import { sendEmail } from './email';
import type { Env } from './env';
import { listRegrets } from './portfolio';

// Pro features are open to paying/comped Pro users and to the owner (for testing).
export async function hasProAccess(env: Env, userId: string) {
  const u = await env.DB.prepare('SELECT email, plan FROM users WHERE id = ?').bind(userId).first<{ email: string; plan: string }>();
  if (!u) return false;
  return u.plan !== 'free' || (await isAdminEmail(env, u.email));
}

type Row = { id: string; regret_id: string | null; threshold_cents: number; fired_at: string | null };
const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const assetNames = (ids: string[]) => ids.map((id) => ASSETS.find((a) => a.id === id)?.name ?? id).join(' + ');

// Current worth of each regret and of everything together, plus a label for each alert.
async function valued(env: Env, userId: string) {
  const rows = await listRegrets(env, userId);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const total = rows.reduce((s, r) => s + r.worthCents, 0);
  const describe = (regretId: string | null) => {
    if (!regretId) return { label: 'All my regrets', worth: total, assets: '' };
    const r = byId.get(regretId);
    if (!r) return null;
    return { label: r.note || r.category, worth: r.worthCents, assets: assetNames(r.assets), year: r.spentOn.slice(0, 4) };
  };
  return { describe, rows };
}

export async function listAlerts(env: Env, userId: string): Promise<Alert[]> {
  const rows = (await env.DB.prepare('SELECT id, regret_id, threshold_cents, fired_at FROM alerts WHERE user_id = ? ORDER BY created_at DESC').bind(userId).all<Row>()).results;
  if (!rows.length) return [];
  const { describe } = await valued(env, userId);
  return rows.flatMap((a) => {
    const d = describe(a.regret_id); if (!d) return [];
    return [{ id: a.id, regretId: a.regret_id, label: d.label, thresholdCents: a.threshold_cents, worthCents: d.worth, firedAt: a.fired_at }];
  });
}

export async function createAlert(env: Env, userId: string, regretId: string | null, thresholdCents: number) {
  const count = (await env.DB.prepare('SELECT COUNT(*) n FROM alerts WHERE user_id = ? AND fired_at IS NULL').bind(userId).first<{ n: number }>())?.n ?? 0;
  if (count >= 25) return { error: 'You can have up to 25 active alerts.' };
  const { describe } = await valued(env, userId);
  const d = describe(regretId);
  if (!d) return { error: 'That regret is gone.' };
  if (d.worth >= thresholdCents) return { error: `That's already worth ${usd(d.worth)}. Pick a higher amount.` };
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO alerts (id, user_id, regret_id, threshold_cents) VALUES (?, ?, ?, ?)').bind(id, userId, regretId, thresholdCents).run();
  return { id };
}

// Daily check (after prices refresh): email each alert that crossed its line, once.
export async function checkAlerts(env: Env) {
  const users = (await env.DB.prepare('SELECT DISTINCT a.user_id, u.email FROM alerts a JOIN users u ON u.id = a.user_id WHERE a.fired_at IS NULL').all<{ user_id: string; email: string }>()).results;
  let checked = 0, fired = 0;
  for (const u of users) {
    if (!(await hasProAccess(env, u.user_id))) continue;
    try {
      const open = (await env.DB.prepare('SELECT id, regret_id, threshold_cents, fired_at FROM alerts WHERE user_id = ? AND fired_at IS NULL').bind(u.user_id).all<Row>()).results;
      const { describe } = await valued(env, u.user_id);
      for (const a of open) {
        checked++;
        const d = describe(a.regret_id);
        if (!d || d.worth < a.threshold_cents) continue;
        await sendMilestone(env, u.email, d, a.threshold_cents);
        await env.DB.prepare("UPDATE alerts SET fired_at = datetime('now'), fired_worth_cents = ? WHERE id = ?").bind(d.worth, a.id).run();
        fired++;
      }
    } catch (e) { console.error('alerts', u.user_id, e); }
  }
  return { checked, fired };
}

async function sendMilestone(env: Env, to: string, d: { label: string; worth: number; assets: string; year?: string }, threshold: number) {
  const what = d.year ? `Your ${d.year} "${d.label}" regret` : 'Your regrets';
  const inWhat = d.assets ? ` in ${d.assets}` : '';
  const subject = `${what} just passed ${usd(threshold)}`;
  const line = `${what} would now be worth ${usd(d.worth)}${inWhat}. That's past the ${usd(threshold)} milestone you set.`;
  const app = env.APP_URL;
  const html = `
    <div style="font-family:Inter,system-ui,sans-serif;max-width:460px;margin:0 auto;padding:24px;color:#0B0D0E">
      <div style="font-weight:800;font-size:18px">Regret<span style="color:#087F50">Folio</span></div>
      <p style="font-size:13px;color:#5B6268;margin:18px 0 4px">Milestone reached</p>
      <div style="font-size:30px;font-weight:800;color:#087F50">${usd(d.worth)}</div>
      <p style="font-size:15px;line-height:1.5">${line}</p>
      <p><a href="${app}/" style="display:inline-block;background:#087F50;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:24px">See your regrets</a></p>
      <p style="font-size:12px;color:#5B6268">Hypothetical value based on historical prices. Not a real holding. Not investment advice.<br>
      You set this alert in RegretFolio. <a href="${app}/settings" style="color:#5B6268">Manage alerts</a></p>
    </div>`;
  await sendEmail(env, to, subject, html, `${line}\n\nSee your regrets: ${app}/\n\nHypothetical, not investment advice. Manage alerts: ${app}/settings`);
}
