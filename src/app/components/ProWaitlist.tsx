import { useState } from 'react';
import { api } from '../api';
import { Link } from 'react-router-dom';
import { PRO_PRICING } from '../../shared';
import { useApp } from '../state';

const PERKS = [
  'A weekly email: what your regrets "earned" this week and your best and worst calls',
  'Any stock, ETF or coin, not just the starter list',
  'Daily and weekly habits that compound automatically, like coffee every weekday',
  'Alerts when a regret passes a milestone you pick',
];

// Pro teaser with a one-tap waitlist. Shown on the dashboard and in Settings.
export function ProWaitlist({ compact }: { compact?: boolean }) {
  const { me, refreshMe, toast } = useApp();
  const [busy, setBusy] = useState(false);
  if (!me || me.plan !== 'free') return null;
  const joined = !!me.proWaitlist;

  const toggle = async () => {
    setBusy(true);
    try {
      await api('/me/waitlist', { method: 'POST', body: { join: !joined } });
      await refreshMe();
      toast(joined ? "You're off the Pro waitlist." : "You're on the list. We'll email you when Pro launches.");
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className="upsell pro-card">
      <div style={{ fontSize: 15, fontWeight: 700 }}>Weekly regret report <span className="pill">Pro · coming soon</span></div>
      {!compact && (
        <ul className="perks">{PERKS.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      <div className="muted" style={{ fontSize: 12 }}>From ${PRO_PRICING.monthly}/month. Waitlist members get a founding price. <Link to="/pro" style={{ color: 'var(--accent)', fontWeight: 600 }}>See everything in Pro</Link></div>
      {joined ? (
        <div className="waitlist-done">
          <span>✓ You're on the waitlist</span>
          <button type="button" className="link-btn" style={{ color: 'var(--muted)', fontSize: 12 }} disabled={busy} onClick={toggle}>Leave</button>
        </div>
      ) : (
        <button type="button" className="btn btn-primary btn-block" style={{ height: 44 }} disabled={busy} onClick={toggle}>
          {busy ? 'Joining…' : 'Join the waitlist'}
        </button>
      )}
    </div>
  );
}
