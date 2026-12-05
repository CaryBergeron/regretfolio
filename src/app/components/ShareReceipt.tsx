import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardData } from '../../shared';
import { api } from '../api';
import { track } from '../analytics';
import { assetName, money, signedMoney } from '../format';
import { Logo } from './Icons';
import { siFacebook, siInstagram, siReddit, siThreads, siTiktok, siWhatsapp, siX } from 'simple-icons';

// Receipt-style share card: on-screen preview plus a 1080x1350 PNG drawn on a canvas
// (portrait size works for Instagram, TikTok, Threads, X and Facebook).

const SITE = 'regretfolio.com';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

type Line = { label: string; value: string };

type Channel = {
  id: string; label: string; bg?: string; path?: string;
  web?: boolean;                                  // opens the network's share page in a new window
  image?: boolean;                                // takes the image file instead of a link
  href?: (url: string, text: string) => string;
};
const enc = encodeURIComponent;
const BUBBLE = 'M12 3C6.5 3 2 6.6 2 11c0 2.4 1.3 4.6 3.5 6.1L4.6 21l4.3-2.3c1 .2 2 .3 3.1.3 5.5 0 10-3.6 10-8s-4.5-8-10-8z';
const MAIL = 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2.4V17h16V7.4l-8 5.3-8-5.3zM5.2 7 12 11.5 18.8 7H5.2z';
const MORE = 'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z';
const LINK_ICON = 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7';
const DOWNLOAD_ICON = 'M12 3v12m0 0-5-5m5 5 5-5M4 19h16';

const SOCIAL: Channel[] = [
  { id: 'facebook', label: 'Facebook', bg: '#0866FF', path: siFacebook.path, web: true, href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
  { id: 'instagram', label: 'Instagram', bg: 'linear-gradient(45deg,#FEDA75,#FA7E1E 25%,#D62976 50%,#962FBF 75%,#4F5BD5)', path: siInstagram.path, image: true },
  { id: 'tiktok', label: 'TikTok', bg: '#000', path: siTiktok.path, image: true },
  { id: 'x', label: 'X', bg: '#000', path: siX.path, web: true, href: (u, t) => `https://x.com/intent/post?text=${enc(t)}&url=${enc(u)}` },
  { id: 'threads', label: 'Threads', bg: '#000', path: siThreads.path, web: true, href: (u, t) => `https://www.threads.net/intent/post?text=${enc(`${t} ${u}`)}` },
  { id: 'whatsapp', label: 'WhatsApp', bg: '#25D366', path: siWhatsapp.path, web: true, href: (u, t) => `https://wa.me/?text=${enc(`${t} ${u}`)}` },
  { id: 'reddit', label: 'Reddit', bg: '#FF4500', path: siReddit.path, web: true, href: (u, t) => `https://www.reddit.com/submit?url=${enc(u)}&title=${enc(t.replace(/:$/, ''))}` },
  { id: 'sms', label: 'Messages', bg: '#34C759', path: BUBBLE, href: (u, t) => `sms:?&body=${enc(`${t} ${u}`)}` },
  { id: 'email', label: 'Email', bg: '#5B6268', path: MAIL, href: (u, t) => `mailto:?subject=${enc('My regret receipt')}&body=${enc(`${t}\n\n${u}`)}` },
  { id: 'more', label: 'More', bg: '#8A9196', path: MORE },
];
const COPY: Channel = { id: 'copy', label: 'Copy link' };
const DOWNLOAD: Channel = { id: 'download', label: 'Download image' };

function receiptLines(data: DashboardData) {
  const top = [...data.recent].sort((a, b) => b.totalSpentCents - a.totalSpentCents).slice(0, 3);
  const items: Line[] = top.map((r) => ({ label: r.category, value: money(r.totalSpentCents) }));
  const best = [...data.assets].sort((a, b) => (b.worthCents - b.spentCents) - (a.worthCents - a.spentCents))[0];
  const gap = data.totals.worthCents - data.totals.spentCents;
  return {
    items,
    more: data.totals.count > items.length ? data.totals.count - items.length : 0,
    spent: money(data.totals.spentCents),
    worth: money(data.totals.worthCents),
    gap: signedMoney(gap),
    gapUp: gap >= 0,
    best: best ? assetName(best.asset) : null,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  };
}

export function ShareReceipt({ data }: { data: DashboardData }) {
  const r = receiptLines(data);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [link, setLink] = useState<{ key: string; url: string; id: string } | null>(null);
  const lastId = useRef<string | null>(null);
  const key = `${r.spent}|${r.worth}|${r.items.map((i) => i.label + i.value).join(',')}`;

  // Draw the card, upload it, and get a public link whose preview shows this receipt.
  const getLink = async () => {
    if (link && link.key === key) return link;
    const portrait = await drawReceipt(r);
    const og = drawPreview(portrait, r);
    const res = await api<{ url: string }>('/share', {
      method: 'POST',
      body: { card: portrait.toDataURL('image/png'), og: og.toDataURL('image/png'), worthCents: data.totals.worthCents },
    });
    track('share_card_created', { card_type: 'receipt' });
    const next = { key, url: res.url, id: res.url.split('/r/')[1] };
    setLink(next); lastId.current = next.id;
    return next;
  };

  const text = `My regrets would be worth ${r.worth}. See what yours are worth:`;

  const download = async () => {
    const url = URL.createObjectURL(await toBlob(await drawReceipt(r)));
    const a = document.createElement('a'); a.href = url; a.download = 'regretfolio-receipt.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const run = async (ch: Channel) => {
    setBusy(true); setNote(null);
    // Web share pages must open inside the click, before any await, or the popup is blocked.
    const win = ch.web ? window.open('about:blank', '_blank', 'width=640,height=700') : null;
    let completed = false;
    try {
      if (ch.id === 'download') {
        await download();
      } else if (ch.image) {
        // Instagram and TikTok take an image, not a link: hand over the file, or save it.
        const file = new File([await toBlob(await drawReceipt(r))], 'regretfolio-receipt.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); completed = true; }
        else { await download(); setNote(`Saved the image. Post it in ${ch.label} and put regretfolio.com in your caption.`); }
      } else if (ch.id === 'copy') {
        // Just the link: extra words make a pasted link turn into a web search.
        const pending = getLink().then((l) => l.url);
        try {
          // ClipboardItem with a promise keeps Safari's permission across the network wait.
          await navigator.clipboard.write([new ClipboardItem({ 'text/plain': pending.then((t) => new Blob([t], { type: 'text/plain' })) })]);
        } catch { await navigator.clipboard.writeText(await pending); }
        setNote('Link copied. Paste it anywhere and your receipt shows up as the preview.');
      } else {
        const l = await getLink();
        const url = l.url;
        if (ch.id === 'more') { await navigator.share({ title: 'My regret receipt', text, url }); completed = true; }
        else {
          const target = ch.href!(url, text);
          if (win) win.location.href = target; else window.location.href = target;
        }
      }
      track('share_card_shared', { channel: ch.id });
      // Server-side count for the admin page; never blocks the share.
      api('/share/tap', { method: 'POST', body: { channel: ch.id, shareId: ch.image || ch.id === 'download' ? null : lastId.current, completed } }).catch(() => {});
    } catch (e) {
      win?.close();
      if ((e as Error).name !== 'AbortError') setNote('Could not share right now. Try again.');
    } finally { setBusy(false); }
  };

  // Opt-in: let RegretFolio post this receipt (anonymously) on its own social accounts.
  const [feature, setFeature] = useState<{ status: string; shareId: string } | null>(null);
  useEffect(() => {
    api<{ featured: { status: string; shareId: string } | null }>('/featured/mine')
      .then((r) => setFeature(r.featured && r.featured.status !== 'rejected' ? r.featured : null)).catch(() => {});
  }, []);
  const featurePosted = feature?.status === 'posted' || feature?.status === 'posting';
  const toggleFeature = async (on: boolean) => {
    setBusy(true); setNote(null);
    try {
      if (on) {
        const l = await getLink();
        const jpg = (await drawReceipt(r)).toDataURL('image/jpeg', 0.9);
        await api(`/share/${l.id}/feature`, { method: 'POST', body: { jpg } });
        setFeature({ status: 'pending', shareId: l.id });
        track('share_card_feature_opt_in', {});
        setNote('Thanks! We may post this receipt on RegretFolio\'s social accounts. Never your name or email.');
      } else {
        await api('/featured/mine', { method: 'DELETE' });
        setFeature(null);
        setNote('Removed. We won\'t post your receipt.');
      }
    } catch (e) { setNote((e as Error).message || 'Could not update that right now.'); }
    finally { setBusy(false); }
  };

  const canNative = typeof navigator !== 'undefined' && !!navigator.share;

  return (
    <section className="card" id="share">
      <div className="section-head"><h2>Your regret receipt</h2></div>
      <div className="receipt-well"><div className="receipt">
        <div className="receipt-head"><Logo size={22} /><b>Regret<span className="brand-accent">Folio</span></b></div>
        <div className="receipt-c">REGRET RECEIPT · {r.date.toUpperCase()}</div>
        <div className="receipt-dash" />
        {r.items.map((l, i) => <div className="receipt-ln" key={i}><span>{l.label}</span><span>{l.value}</span></div>)}
        {r.more > 0 && <div className="receipt-ln muted"><span>+ {r.more} more</span><span /></div>}
        <div className="receipt-dash" />
        <div className="receipt-ln"><span>Total spent</span><span>{r.spent}</span></div>
        <div className="receipt-ln big"><span>IF INVESTED</span><span className="up">{r.worth}</span></div>
        <div className="receipt-ln"><span>Regret gap</span><span className={r.gapUp ? 'up' : 'down'}>{r.gap}</span></div>
        <div className="receipt-dash" />
        <div className="receipt-c sm">Hypothetical. Not investment advice.<br />{SITE}</div>
      </div></div>
      <div className="share-box">
        <div className="share-title">Share your receipt</div>
        <div className="share-icons">
          {SOCIAL.filter((ch) => ch.id !== 'more' || canNative).map((ch) => (
            <button key={ch.id} className="share-icon" disabled={busy} onClick={() => run(ch)} aria-label={`Share on ${ch.label}`} title={ch.label}>
              <span className="share-dot" style={{ background: ch.bg }}>
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={ch.path} fill="#fff" /></svg>
              </span>
              <span className="share-label">{ch.label}</span>
            </button>
          ))}
        </div>
        <div className="share-actions">
          <button className="btn" disabled={busy} onClick={() => run(COPY)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={LINK_ICON} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Copy link
          </button>
          <button className="btn" disabled={busy} onClick={() => run(DOWNLOAD)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={DOWNLOAD_ICON} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Download
          </button>
        </div>
        <label className="feature-opt">
          <input type="checkbox" disabled={busy || featurePosted} checked={!!feature && !featurePosted} onChange={(e) => toggleFeature(e.target.checked)} />
          <span>
            <b>Feature my receipt anonymously</b>
            <span className="muted">
              {featurePosted ? 'Your receipt was featured on our socials. Thanks!'
                : 'Lets RegretFolio post this receipt on our Facebook, Instagram and X. Just the card, never your name or email. Uncheck anytime before it posts.'}
            </span>
          </span>
        </label>
        {note && <div className="disclaimer share-note">{note}</div>}
        <div className="disclaimer">Shared links show this receipt, never your name or email.</div>
      </div>
    </section>
  );
}

// Small call-to-action used in the footer for signed-in users.
export function ShareCta() {
  return (
    <Link className="share-cta" to="/#share">
      <Logo size={28} />
      <span><b>Share your regret receipt</b><br /><span className="muted">Post your totals and see if friends can top them.</span></span>
    </Link>
  );
}

const REC = 'M28 16h44v62l-5.5 6-5.5-6-5.5 6-5.5-6-5.5 6-5.5-6-5.5 6-5.5-6z';

async function drawReceipt(r: ReturnType<typeof receiptLines>): Promise<HTMLCanvasElement> {
  await document.fonts.ready;
  const W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const green = '#087F50', ink = '#0B0D0E', muted = '#5B6268';
  g.fillStyle = green; g.fillRect(0, 0, W, H);

  // Work out the receipt height from its rows, then center paper + tagline vertically.
  const rows = r.items.length + (r.more ? 1 : 0);
  const contentEnd = 375 + rows * 58 + 6 + 62 + 74 + 66 + 56 + (r.best ? 50 : 0);
  const dashY = contentEnd + 6, discY = dashY + 66, urlY = discY + 42;
  const x0 = 130, x1 = 950, y0 = 120, y1 = urlY + 56, tooth = 30;
  const blockH = (y1 + 22 - y0) + 110;
  g.translate(0, Math.max(0, (H - blockH) / 2 - y0));
  g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 40; g.shadowOffsetY = 16;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1);
  for (let x = x1, up = false; x > x0; x -= tooth / 2, up = !up) g.lineTo(x - tooth / 2, up ? y1 : y1 + 22);
  g.lineTo(x0, y1); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.restore();

  // Logo + wordmark.
  const icon = (x: number, y: number, s: number) => {
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
    g.fillStyle = green; g.beginPath(); g.roundRect(0, 0, 100, 100, 22); g.fill();
    g.fillStyle = '#fff'; g.fill(new Path2D(REC));
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(8,127,80,.3)'; g.lineWidth = 4.5; g.stroke(new Path2D('M37 28h20M37 36h13'));
    g.strokeStyle = green; g.lineWidth = 6.5; g.stroke(new Path2D('M37 66l9.5-9.5 6.5 5.5 11-12.5M56 49.5h8v8'));
    g.restore();
  };
  g.font = '800 46px Inter, system-ui, sans-serif';
  const w1 = g.measureText('Regret').width, w2 = g.measureText('Folio').width, total = 60 + 16 + w1 + w2;
  const lx = (W - total) / 2;
  icon(lx, 168, 60);
  g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText('Regret', lx + 76, 200);
  g.fillStyle = green; g.fillText('Folio', lx + 76 + w1, 200);

  const center = (t: string, y: number, font: string, color = muted) => { g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.fillText(t, W / 2, y); g.textAlign = 'left'; };
  const dash = (y: number) => { g.save(); g.setLineDash([12, 10]); g.strokeStyle = '#C9CED2'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0 + 50, y); g.lineTo(x1 - 50, y); g.stroke(); g.restore(); };
  const row = (l: string, v: string, y: number, font: string, vColor = ink, lColor = ink) => {
    g.font = font; g.fillStyle = lColor; g.textAlign = 'left'; g.fillText(l, x0 + 50, y);
    g.fillStyle = vColor; g.textAlign = 'right'; g.fillText(v, x1 - 50, y); g.textAlign = 'left';
  };

  center(`REGRET RECEIPT · ${r.date.toUpperCase()}`, 270, `500 26px ${MONO}`);
  dash(320);
  let y = 375;
  for (const l of r.items) { row(l.label, l.value, y, `500 34px ${MONO}`); y += 58; }
  if (r.more) { row(`+ ${r.more} more`, '', y, `500 30px ${MONO}`, muted, muted); y += 58; }
  y += 6; dash(y); y += 62;
  row('Total spent', r.spent, y, `500 34px ${MONO}`); y += 74;
  row('IF INVESTED', r.worth, y, `800 44px ${MONO}`, green); y += 66;
  row('Regret gap', r.gap, y, `700 34px ${MONO}`, r.gapUp ? green : '#B93A0A'); y += 56;
  if (r.best) { row('Best pick', r.best, y, `500 30px ${MONO}`, muted, muted); y += 50; }
  dash(dashY);
  center('Hypothetical. Not investment advice.', discY, `500 24px ${MONO}`);
  center(SITE, urlY, `700 28px ${MONO}`, ink);
  center('See what your regrets are worth.', y1 + 22 + 80, '700 40px Inter, system-ui, sans-serif', '#fff');

  return c;
}

const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));

// 1200x630 link-preview image (what Facebook, X and iMessage show): headline on the
// left, the receipt on the right.
function drawPreview(portrait: HTMLCanvasElement, r: ReturnType<typeof receiptLines>) {
  const W = 1200, H = 630, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#087F50'; g.fillRect(0, 0, W, H);
  const ph = H, pw = Math.round(portrait.width * (ph / portrait.height));
  g.drawImage(portrait, W - pw - 20, 0, pw, ph);
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  g.font = '600 34px Inter, system-ui, sans-serif'; g.globalAlpha = 0.85;
  g.fillText('My regrets would be worth', 64, 210);
  g.globalAlpha = 1;
  let size = 96; g.font = `800 ${size}px Inter, system-ui, sans-serif`;
  while (g.measureText(r.worth).width > 560 && size > 48) { size -= 4; g.font = `800 ${size}px Inter, system-ui, sans-serif`; }
  g.fillText(r.worth, 64, 210 + size + 10);
  g.font = '500 30px Inter, system-ui, sans-serif'; g.globalAlpha = 0.85;
  g.fillText(`if I'd invested ${r.spent} instead.`, 64, 210 + size + 64);
  g.globalAlpha = 1; g.font = '700 32px Inter, system-ui, sans-serif';
  g.fillText('What are yours worth? regretfolio.com', 64, 540);
  g.font = '500 20px Inter, system-ui, sans-serif'; g.globalAlpha = 0.7;
  g.fillText('Hypothetical. Not investment advice.', 64, 580);
  return c;
}
