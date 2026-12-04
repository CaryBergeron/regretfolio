// Client analytics helper. Events go through our own API (allowlisted server-side), cookieless.
const anonId = (() => {
  try {
    let id = sessionStorage.getItem('rf-anon');
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem('rf-anon', id); }
    return id;
  } catch { return crypto.randomUUID(); }
})();

export function track(event: string, props: Record<string, unknown> = {}) {
  fetch('/api/track', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', keepalive: true,
    body: JSON.stringify({ event, props, anonId })
  }).catch(() => {});
}

// First-touch attribution, kept for the session and sent with the signup request.
export function attribution(): Record<string, string> {
  try {
    const saved = sessionStorage.getItem('rf-attr');
    if (saved) return JSON.parse(saved);
    const q = new URLSearchParams(location.search);
    const a: Record<string, string> = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) { const v = q.get(k); if (v) a[k] = v; }
    // Share links (/r/<id>) are kept short, so tag them here instead of in the URL.
    if (!a.utm_source && location.pathname.startsWith('/r/')) Object.assign(a, { utm_source: 'share_card', utm_medium: 'social', utm_campaign: 'receipt' });
    const ref = q.get('ref'); if (ref) a.ref_code = ref;
    sessionStorage.setItem('rf-attr', JSON.stringify(a));
    return a;
  } catch { return {}; }
}

export const platform = () => (window.matchMedia('(display-mode: standalone)').matches ? 'pwa' : /Mobi/i.test(navigator.userAgent) ? 'mobile_web' : 'desktop_web');

window.addEventListener('appinstalled', () => track('pwa_installed'));
