// Posting adapters for RegretFolio's own Facebook Page, Instagram Business account and X account.
// Each one is off until its secrets are set (see SETUP.md, "Social auto-posting").

import type { Env } from './env';
import type { Platform } from '../social';

export type PostInput = { text: string; imageUrl: string; jpg: Uint8Array };
export type PostResult = { ok: true; id: string } | { ok: false; error: string };

export function configured(env: Env): Record<Platform, boolean> {
  return {
    facebook: !!(env.META_PAGE_ID && env.META_PAGE_TOKEN),
    instagram: !!(env.META_IG_USER_ID && env.META_PAGE_TOKEN),
    x: !!(env.X_API_KEY && env.X_API_SECRET && env.X_ACCESS_TOKEN && env.X_ACCESS_SECRET),
  };
}

export async function postTo(env: Env, platform: Platform, input: PostInput): Promise<PostResult> {
  try {
    if (platform === 'facebook') return await postFacebook(env, input);
    if (platform === 'instagram') return await postInstagram(env, input);
    return await postX(env, input);
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 300) };
  }
}

// ---------- Meta (Facebook Page + Instagram) ----------

const graph = (env: Env, path: string) => `https://graph.facebook.com/${env.META_GRAPH_VERSION || 'v24.0'}/${path}`;

async function graphPost(env: Env, path: string, params: Record<string, string>) {
  const res = await fetch(graph(env, path), {
    method: 'POST',
    body: new URLSearchParams({ ...params, access_token: env.META_PAGE_TOKEN! }),
  });
  const data = await res.json<any>().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`Meta: ${data.error?.message ?? res.status}`);
  return data;
}

async function postFacebook(env: Env, { text, imageUrl }: PostInput): Promise<PostResult> {
  // Photo post on the Page: Meta fetches the image from our public URL.
  const d = await graphPost(env, `${env.META_PAGE_ID}/photos`, { url: imageUrl, caption: text, published: 'true' });
  return { ok: true, id: String(d.post_id ?? d.id) };
}

async function postInstagram(env: Env, { text, imageUrl }: PostInput): Promise<PostResult> {
  const ig = env.META_IG_USER_ID!;
  const container = await graphPost(env, `${ig}/media`, { image_url: imageUrl, caption: text });
  // Images are usually ready at once; give Meta a few seconds if not.
  let lastErr = '';
  for (let i = 0; i < 4; i++) {
    try {
      const d = await graphPost(env, `${ig}/media_publish`, { creation_id: container.id });
      return { ok: true, id: String(d.id) };
    } catch (e) {
      lastErr = (e as Error).message;
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  throw new Error(lastErr || 'Instagram did not publish');
}

// ---------- X (OAuth 1.0a user context) ----------

const pct = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

async function oauthHeader(env: Env, method: string, url: string) {
  const p: Record<string, string> = {
    oauth_consumer_key: env.X_API_KEY!,
    oauth_nonce: crypto.randomUUID().replace(/-/g, ''),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: env.X_ACCESS_TOKEN!,
    oauth_version: '1.0',
  };
  // JSON and multipart bodies are not part of the signature; only oauth_* (no query here).
  const paramStr = Object.keys(p).sort().map((k) => `${pct(k)}=${pct(p[k])}`).join('&');
  const base = [method.toUpperCase(), pct(url), pct(paramStr)].join('&');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`${pct(env.X_API_SECRET!)}&${pct(env.X_ACCESS_SECRET!)}`),
    { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(base)));
  p.oauth_signature = btoa(String.fromCharCode(...sig));
  return 'OAuth ' + Object.keys(p).sort().map((k) => `${pct(k)}="${pct(p[k])}"`).join(', ');
}

async function xFetch(env: Env, url: string, body: BodyInit, json = false) {
  const headers: Record<string, string> = { Authorization: await oauthHeader(env, 'POST', url) };
  if (json) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { method: 'POST', headers, body });
  const data = await res.json<any>().catch(() => ({}));
  if (!res.ok || data.errors?.length && !data.data) {
    const msg = data.detail ?? data.title ?? data.errors?.[0]?.message ?? res.status;
    throw new Error(`X: ${msg}`);
  }
  return data;
}

async function postX(env: Env, { text, jpg }: PostInput): Promise<PostResult> {
  const form = new FormData();
  form.append('media', new Blob([jpg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }), 'regret-receipt.jpg');
  form.append('media_category', 'tweet_image');
  const media = await xFetch(env, 'https://api.x.com/2/media/upload', form);
  const mediaId = media.data?.id ?? media.media_id_string;
  if (!mediaId) throw new Error('X: media upload returned no id');
  const post = await xFetch(env, 'https://api.x.com/2/tweets', JSON.stringify({ text, media: { media_ids: [String(mediaId)] } }), true);
  return { ok: true, id: String(post.data.id) };
}
