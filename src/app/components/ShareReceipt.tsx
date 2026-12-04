import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardData } from '../../shared';
import { api } from '../api';
import { track } from '../analytics';
import { assetName, money, signedMoney } from '../format';
import { Logo } from './Icons';

// Receipt-style share card: on-screen preview plus a 1080x1350 PNG drawn on a canvas
// (portrait size works for Instagram, TikTok, Threads, X and Facebook).

const SITE = 'regretfolio.com';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

type Line = { label: string; value: string };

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
  const [link, setLink] = useState<{ key: string; url: string } | null>(null);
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
    const next = { key, url: `${res.url}?utm_source=share_card&utm_medium=social&utm_campaign=receipt` };
    setLink(next);
    return next;
  };

  const run = async (mode: 'share' | 'facebook' | 'copy' | 'download') => {
    setBusy(true); setNote(null);
    // Facebook's share window must open inside the click, before any await, or it's blocked.
    const fb = mode === 'facebook' ? window.open('about:blank', '_blank', 'width=640,height=640') : null;
    try {
      if (mode === 'download') {
        const url = URL.createObjectURL(await toBlob(await drawReceipt(r)));
        const a = document.createElement('a'); a.href = url; a.download = 'regretfolio-receipt.png'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        track('share_card_shared', { channel: 'download' });
        return;
      }
      const l = await getLink();
      const text = `My regrets would be worth ${r.worth}. See what yours are worth:`;
      if (mode === 'facebook') {
        const u = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(l.url)}`;
        if (fb) fb.location.href = u; else window.open(u, '_blank');
        track('share_card_shared', { channel: 'facebook' });
        return;
      }
      if (mode === 'share' && navigator.share) {
        await navigator.share({ title: 'My regret receipt', text, url: l.url });
        track('share_card_shared', { channel: 'native' });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${l.url}`);
      setNote('Link copied. Paste it into any post and your receipt shows up as the preview.');
      track('share_card_shared', { channel: 'copy' });
    } catch (e) {
      fb?.close();
      if ((e as Error).name !== 'AbortError') setNote('Could not make your share link. Try again.');
    } finally { setBusy(false); }
  };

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
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 18 }}>
        <button className="btn btn-primary" disabled={busy} onClick={() => run('share')}>Share</button>
        <button className="btn" disabled={busy} onClick={() => run('facebook')}>Facebook</button>
        <button className="btn" disabled={busy} onClick={() => run('copy')}>Copy link</button>
        <button className="btn" disabled={busy} onClick={() => run('download')}>Download image</button>
      </div>
      <div className="disclaimer" style={{ marginTop: 8 }}>Sharing makes a public link showing this receipt (no name or email).</div>
      {note && <div className="disclaimer" style={{ marginTop: 8 }}>{note}</div>}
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
