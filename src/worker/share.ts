import type { Env } from './env';

// Share links: regretfolio.com/r/<id> serves the app's index.html with link-preview
// tags pointing at that share's own image, so Facebook and others show the receipt.

export const SHARE_ID = /^[A-Za-z0-9]{10}$/;
const MAX_PNG = 2_000_000;

export function newShareId() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(b, (x) => abc[x % abc.length]).join('');
}

export function decodePng(b64: unknown): Uint8Array | null {
  if (typeof b64 !== 'string' || b64.length > MAX_PNG * 1.4) return null;
  try {
    const bin = atob(b64.replace(/^data:image\/png;base64,/, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return out.length <= MAX_PNG && sig.every((v, i) => out[i] === v) ? out : null;
  } catch { return null; }
}

export async function sharePage(req: Request, env: Env, id: string): Promise<Response> {
  const row = SHARE_ID.test(id)
    ? await env.DB.prepare('SELECT worth_cents FROM shares WHERE id = ?').bind(id).first<{ worth_cents: number }>()
    : null;
  const shell = await env.ASSETS.fetch(new Request(new URL('/index.html', req.url)));
  if (!row) return shell;
  const origin = new URL(req.url).origin;
  const worth = (row.worth_cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const title = `My regrets would be worth ${worth}`;
  const desc = 'See what your regret purchases would be worth if you had invested the money instead. Hypothetical, not advice.';
  const img = `${origin}/api/share/${id}/og.png`;
  const set: Record<string, string> = {
    'og:title': title, 'og:description': desc, 'og:url': `${origin}/r/${id}`, 'og:image': img,
    'twitter:image': img, description: desc,
  };
  const res = new HTMLRewriter()
    .on('meta', { element(el) {
      const key = el.getAttribute('property') ?? el.getAttribute('name');
      if (key && key in set) el.setAttribute('content', set[key]);
    } })
    .on('title', { element(el) { el.setInnerContent(`${title} · RegretFolio`); } })
    .transform(shell);
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'public, max-age=300');
  return out;
}
