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

export const decodePng = (b64: unknown) => decodeImage(b64, 'png');

export function decodeImage(b64: unknown, kind: 'png' | 'jpeg'): Uint8Array | null {
  if (typeof b64 !== 'string' || b64.length > MAX_PNG * 1.4) return null;
  try {
    const bin = atob(b64.replace(/^data:image\/(png|jpeg);base64,/, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    const sig = kind === 'png' ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] : [0xff, 0xd8, 0xff];
    return out.length <= MAX_PNG && sig.every((v, i) => out[i] === v) ? out : null;
  } catch { return null; }
}

export const SHARE_CHANNELS = ['facebook', 'instagram', 'tiktok', 'x', 'threads', 'whatsapp', 'reddit', 'sms', 'email', 'more', 'copy', 'download'];

// Who fetched a share link. Preview bots fetch it when the link is pasted into a post
// or chat, so a preview is the best sign it was actually shared.
export function classifyAgent(ua: string): { kind: 'visit' | 'preview'; agent: string } {
  if (/facebookexternalhit|Facebot/i.test(ua) && /Twitterbot/i.test(ua)) return { kind: 'preview', agent: 'imessage' };
  const bots: [RegExp, string][] = [
    [/facebookexternalhit|Facebot|meta-externalagent/i, 'facebook'], [/Twitterbot/i, 'x'], [/WhatsApp/i, 'whatsapp'],
    [/redditbot/i, 'reddit'], [/Slackbot/i, 'slack'], [/Discordbot/i, 'discord'], [/LinkedInBot/i, 'linkedin'],
    [/TelegramBot/i, 'telegram'], [/Threads|Barcelona/i, 'threads'], [/Google-InspectionTool|Googlebot|bingbot/i, 'search'],
  ];
  for (const [re, agent] of bots) if (re.test(ua)) return { kind: 'preview', agent };
  if (!ua || /bot|crawl|spider|preview|fetch|curl|wget|python|headless/i.test(ua)) return { kind: 'preview', agent: 'other' };
  return { kind: 'visit', agent: /Mobi|Android|iPhone/i.test(ua) ? 'mobile' : 'desktop' };
}

export async function sharePage(req: Request, env: Env, id: string, ctx?: ExecutionContext): Promise<Response> {
  const row = SHARE_ID.test(id)
    ? await env.DB.prepare('SELECT worth_cents FROM shares WHERE id = ?').bind(id).first<{ worth_cents: number }>()
    : null;
  const shell = await env.ASSETS.fetch(new Request(new URL('/index.html', req.url)));
  if (!row) return shell;
  const { kind, agent } = classifyAgent(req.headers.get('User-Agent') ?? '');
  const log = env.DB.prepare('INSERT INTO share_views (share_id, kind, agent) VALUES (?, ?, ?)').bind(id, kind, agent).run().catch(console.error);
  if (ctx) ctx.waitUntil(log); else await log;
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
