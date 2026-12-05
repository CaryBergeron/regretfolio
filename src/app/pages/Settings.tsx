import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Back } from '../components/Icons';
import { useApp } from '../state';
import { ProWaitlist } from '../components/ProWaitlist';
import { MilestoneAlerts } from '../components/Alerts';

export function SettingsPage() {
  const { me, setTheme, refreshMe, toast } = useApp();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!me) return null;

  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }); await refreshMe(); navigate('/login'); };
  const deleteAccount = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    await api('/me', { method: 'DELETE' });
    toast('Your account and regrets were deleted.');
    await refreshMe(); navigate('/login');
  };

  const themes = [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']] as const;
  const rows = [
    { label: 'Usual mix', value: me.usualMix.map((m) => `${m.asset} ${m.pct}`).join(' · '), to: '/log' },
    { label: 'Email', value: me.email }
  ];

  return (
    <div className="sheet">
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 4px' }}>
        <button className="icon-btn mobile-only" aria-label="Back" onClick={() => navigate(-1)}><Back /></button>
        <h1 style={{ fontSize: 20, fontWeight: 800, paddingLeft: 12 }}>Settings</h1>
      </div>

      <div style={{ margin: '10px 20px 0' }}>
        <div className="muted" style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{me.plan !== 'free' ? "You're on Pro" : me.proAccess ? 'Free plan · Pro features on for testing (admin)' : "You're on the free plan"}</div>
        <ProWaitlist compact />
      </div>

      <div className="muted" style={{ padding: '20px 20px 8px', fontSize: 13, fontWeight: 600 }}>Milestone alerts</div>
      <MilestoneAlerts />

      <div className="muted" style={{ padding: '20px 20px 8px', fontSize: 13, fontWeight: 600 }}>Appearance</div>
      <div className="segmented" style={{ margin: '0 20px' }} role="group" aria-label="Theme">
        {themes.map(([v, label]) => (
          <button key={v} aria-pressed={me.theme === v} onClick={() => setTheme(v)}>{label}</button>
        ))}
      </div>

      <div className="muted" style={{ padding: '20px 20px 4px', fontSize: 13, fontWeight: 600 }}>Preferences</div>
      <div style={{ padding: '0 20px' }}>
        {rows.map((r) => (
          <div className="row" key={r.label} style={{ minHeight: 52 }}>
            <span className="grow" style={{ fontSize: 15, fontWeight: 500 }}>{r.label}</span>
            <span className="muted" style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.value}</span>
          </div>
        ))}
      </div>
      {me.isAdmin && <Link to="/admin" className="row" style={{ margin: '0 20px', minHeight: 52, color: 'inherit', textDecoration: 'none' }}>
        <span className="grow" style={{ fontSize: 15, fontWeight: 500 }}>Admin dashboard</span><span className="muted">›</span></Link>}
      <div className="hint" style={{ padding: '6px 20px 0' }}>Change your usual mix any time from Log a regret › More options.</div>

      <div className="disclaimer" style={{ padding: '18px 20px 0', lineHeight: 1.5, fontSize: 11 }}>
        RegretFolio shows hypothetical returns. Not investment advice. <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
      </div>
      <div style={{ padding: '10px 20px 0', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <button className="link-btn" style={{ color: 'var(--down)', fontSize: 15 }} onClick={signOut}>Sign out</button>
        <button className="link-btn" style={{ color: 'var(--muted)', fontSize: 13 }} onClick={deleteAccount}>
          {confirmDelete ? 'Tap again to permanently delete your account and regrets' : 'Delete my account'}
        </button>
      </div>
    </div>
  );
}
