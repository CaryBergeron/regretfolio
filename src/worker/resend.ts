// Resend contacts and segments, used to email the Pro waitlist with Resend Broadcasts.
// Needs a Resend API key with Full access (a Sending-only key can't manage contacts).
import type { Env } from './env';

export const WAITLIST_SEGMENT = 'Pro waitlist';

async function call<T>(env: Env, method: string, path: string, body?: unknown): Promise<T> {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set');
  const res = await fetch(`https://api.resend.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new ResendError(res.status, text.slice(0, 300));
  return (text ? JSON.parse(text) : {}) as T;
}

export class ResendError extends Error {
  status: number;
  constructor(status: number, body: string) { super(`Resend ${status}: ${body}`); this.status = status; }
}

// Find a segment by name, creating it if needed.
export async function segmentId(env: Env, name: string) {
  const list = await call<{ data: { id: string; name: string }[] }>(env, 'GET', '/segments');
  const found = list.data.find((s) => s.name === name);
  if (found) return found.id;
  return (await call<{ id: string }>(env, 'POST', '/segments', { name })).id;
}

// Create the contact if it doesn't exist yet (an existing contact is fine).
export async function ensureContact(env: Env, email: string) {
  try { await call(env, 'POST', '/contacts', { email, unsubscribed: false }); }
  catch (e) { if (!(e instanceof ResendError) || ![400, 409, 422].includes(e.status)) throw e; }
}

export async function addToSegment(env: Env, email: string, segment: string) {
  await ensureContact(env, email);
  await call(env, 'POST', `/contacts/${encodeURIComponent(email)}/segments/${segment}`);
}

export async function removeFromSegment(env: Env, email: string, segment: string) {
  try { await call(env, 'DELETE', `/contacts/${encodeURIComponent(email)}/segments/${segment}`); }
  catch (e) { if (!(e instanceof ResendError) || e.status !== 404) throw e; }
}
