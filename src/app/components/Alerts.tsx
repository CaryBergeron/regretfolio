import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Alert, RegretRow } from '../../shared';
import { api } from '../api';
import { moneyShort, parseDollars } from '../format';
import { useApp } from '../state';
import { Trash } from './Icons';

// Milestone alerts (Pro): email me once when a regret, or all of them, passes an amount.
export function MilestoneAlerts() {
  const { me, toast } = useApp();
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [regrets, setRegrets] = useState<RegretRow[]>([]);
  const [target, setTarget] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pro = !!me?.proAccess;

  const load = () => {
    api<Alert[]>('/alerts').then(setAlerts).catch(() => setAlerts([]));
    api<RegretRow[]>('/regrets').then(setRegrets).catch(() => {});
  };
  useEffect(() => { if (pro) load(); }, [pro]);

  if (!pro) return (
    <div className="subbox" style={{ margin: '0 20px' }}>
      <div style={{ fontWeight: 700 }}>Milestone alerts <span className="pill pill-pro">Pro</span></div>
      <div className="muted" style={{ fontSize: 13 }}>Get an email when a regret passes an amount you pick, like "Your 2022 DoorDash habit just passed $5,000 in NVIDIA." <Link to="/pro" style={{ color: 'var(--accent)', fontWeight: 600 }}>See Pro</Link></div>
    </div>
  );

  const selected = target ? regrets.find((r) => r.id === target) : null;
  const now = selected ? selected.worthCents : regrets.reduce((s, r) => s + r.worthCents, 0);
  // Suggest the next round number above today's value.
  const suggest = (() => {
    if (!now) return 1000;
    const d = now / 100, step = 10 ** Math.floor(Math.log10(d));
    return Math.ceil((d + 1) / step) * step;
  })();

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseDollars(amount || String(suggest));
    if (!cents) return setError('Enter an amount.');
    setBusy(true); setError(null);
    try {
      await api('/alerts', { method: 'POST', body: { regretId: target || null, thresholdCents: cents } });
      setAmount(''); toast(`We'll email you when it passes ${moneyShort(cents)}.`); load();
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  const remove = async (id: string) => {
    await api(`/alerts/${id}`, { method: 'DELETE' });
    setAlerts((a) => a?.filter((x) => x.id !== id) ?? null);
  };

  return (
    <div style={{ padding: '0 20px' }}>
      <form className="alert-form" onSubmit={add}>
        <div className="field">
          <label htmlFor="alert-target">When</label>
          <select id="alert-target" className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">All my regrets</option>
            {regrets.map((r) => <option key={r.id} value={r.id}>{r.note || r.category} ({r.spentOn.slice(0, 4)})</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="alert-amount">Passes</label>
          <input id="alert-amount" className="input" inputMode="decimal" placeholder={`$${suggest.toLocaleString()}`} value={amount ? `$${amount}` : ''}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, '').slice(0, 10))} />
        </div>
        <button className="btn btn-primary" disabled={busy}>Add alert</button>
      </form>
      <div className="hint">Worth {moneyShort(now)} today. We check once a day after markets close and email you once.</div>
      {error && <div className="error">{error}</div>}
      {alerts?.map((a) => (
        <div className="row" key={a.id} style={{ minHeight: 52 }}>
          <div className="grow">
            <div style={{ fontWeight: 600 }}>{a.label} passes {moneyShort(a.thresholdCents)}</div>
            <div className="muted" style={{ fontSize: 13 }}>
              {a.firedAt ? `Sent ${a.firedAt.slice(0, 10)}` : `Now ${moneyShort(a.worthCents)} · ${Math.min(99, Math.round((a.worthCents / a.thresholdCents) * 100))}% of the way`}
            </div>
          </div>
          <button className="icon-btn" aria-label={`Delete alert for ${a.label}`} onClick={() => remove(a.id)}><Trash /></button>
        </div>
      ))}
    </div>
  );
}
