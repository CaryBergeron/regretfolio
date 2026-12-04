import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardData } from '../../shared';
import { track } from '../analytics';
import { assetName, money, signedMoney } from '../format';
import { Logo } from './Icons';

// Receipt-style share card: on-screen preview plus a 1080x1350 PNG drawn on a canvas
// (portrait size works for Instagram, TikTok, Threads, X and Facebook).

const SITE = 'regretfolio.com';
const SHARE_URL = 'https://regretfolio.com/?utm_source=share_card&utm_medium=social&utm_campaign=receipt';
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

  const run = async (mode: 'share' | 'download') => {
    setBusy(true); setNote(null);
    try {
      const blob = await drawReceipt(r);
      track('share_card_created', { card_type: 'receipt' });
      const file = new File([blob], 'regretfolio-receipt.png', { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (mode === 'share' && nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], text: `My regrets would be worth ${r.worth}. See what yours are worth: ${SHARE_URL}` });
        track('share_card_shared', { channel: 'native' });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'regretfolio-receipt.png'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        track('share_card_shared', { channel: 'download' });
        if (mode === 'share') setNote('Saved the image. Post it anywhere.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setNote('Could not make the image. Try again.');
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
      <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
        <button className="btn btn-primary" style={{ flex: 1 }} disabled={busy} onClick={() => run('share')}>Share</button>
        <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => run('download')}>Download image</button>
      </div>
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

async function drawReceipt(r: ReturnType<typeof receiptLines>): Promise<Blob> {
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

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
}
