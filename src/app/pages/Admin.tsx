import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AdminStats } from '../../shared';
import { api, ApiError } from '../api';
import { moneyShort } from '../format';

const LINKS = [
  { label: 'PostHog', href: 'https://us.posthog.com/project/789030' },
  { label: 'Stripe', href: 'https://dashboard.stripe.com' },
  { label: 'Cloudflare', href: 'https://dash.cloudflare.com' },
  { label: 'Resend', href: 'https://resend.com/emails' },
];

// SQLite stores UTC as "YYYY-MM-DD HH:MM:SS"; show it in the viewer's own time zone.
const when = (s: string | null) => {
  if (!s) return '—';
  const d = new Date(s.replace(' ', 'T') + 'Z');
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function AdminPage() {
  const [data, setData] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => api<AdminStats>('/admin/stats').then(setData).catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'notfound' : (e as Error).message));
  useEffect(() => { document.title = 'Admin · RegretFolio'; load(); }, []);

  if (error === 'notfound') return <section className="card"><h1 style={{ fontSize: 22, fontWeight: 800 }}>Page not found</h1><p className="lead"><Link to="/">Back to your dashboard</Link></p></section>;
  if (error) return <section className="card"><p className="error">{error}</p></section>;
  if (!data) return <section className="card"><div className="skeleton" style={{ height: 320 }} /></section>;

  const { users, regrets, active, plans } = data;
  const activation = users.total ? Math.round((users.activated / users.total) * 100) : 0;
  const max = Math.max(1, ...data.signupsByDay.map((d) => d.n));

  return (
    <div className="admin">
      <section className="card">
        <div className="section-head">
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Admin</h1>
          <button className="link-btn" onClick={() => { setData(null); load(); }}>Refresh</button>
        </div>
        <div className="admin-links">
          {LINKS.map((l) => <a key={l.label} className="chip" href={l.href} target="_blank" rel="noreferrer">{l.label} ↗</a>)}
        </div>

        <h2 className="admin-h">Signups</h2>
        <div className="stats">
          <Stat label="Last 24 hours" value={users.last24h} />
          <Stat label="Last 7 days" value={users.last7d} />
          <Stat label="Last 30 days" value={users.last30d} />
          <Stat label="Total" value={users.total} />
        </div>
        <div className="bars" aria-label="Signups per day, last 30 days">
          {data.signupsByDay.map((d) => (
            <div key={d.day} className="bar" title={`${d.day}: ${d.n}`} style={{ height: `${Math.max(3, (d.n / max) * 100)}%`, opacity: d.n ? 1 : 0.25 }} />
          ))}
        </div>
        <div className="hint">Signups per day, last 30 days (UTC)</div>

        <h2 className="admin-h">Engagement</h2>
        <div className="stats">
          <Stat label="Logged a regret" value={`${activation}%`} sub={`${users.activated} of ${users.total} users`} />
          <Stat label="Active loggers, 7 days" value={active.last7d} sub={`${active.last30d} in 30 days`} />
          <Stat label="Regrets logged" value={regrets.total} sub={`${regrets.last7d} in last 7 days`} />
          <Stat label="Total logged" value={moneyShort(regrets.totalCents)} sub={regrets.total ? `avg ${moneyShort(Math.round(regrets.totalCents / regrets.total))}` : undefined} />
        </div>

        <h2 className="admin-h">Site-wide totals (anonymous, for posts)</h2>
        <div className="stats">
          <Stat label="Regrets logged" value={regrets.total.toLocaleString()} />
          <Stat label="Money spent" value={moneyShort(regrets.totalCents)} />
          <Stat label="Worth today if invested" value={moneyShort(regrets.worthCents)}
            sub={regrets.totalCents ? `${regrets.worthCents >= regrets.totalCents ? '+' : '−'}${Math.abs(Math.round((regrets.worthCents / regrets.totalCents - 1) * 100))}% hypothetical` : undefined} />
        </div>
        <div className="hint" style={{ marginTop: 8 }}>
          Ready to paste: "RegretFolio users have logged {regrets.total.toLocaleString()} regrets totaling {moneyShort(regrets.totalCents)}. Invested instead, that would be {moneyShort(regrets.worthCents)} today (hypothetical, not investment advice)."
        </div>

        <h2 className="admin-h">Plans</h2>
        {data.waitlistEmails.length > 0 && (
          <button className="link-btn" style={{ marginBottom: 10 }} onClick={() => {
            const csv = 'email,joined_utc\n' + data.waitlistEmails.map((w) => `${w.email},${w.joined}`).join('\n');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            a.download = 'regretfolio-pro-waitlist.csv'; a.click();
          }}>Download waitlist CSV ({data.waitlistEmails.length})</button>
        )}
        <div className="stats">
          <Stat label="Pro waitlist" value={plans.waitlist} sub={users.total ? `${Math.round((plans.waitlist / users.total) * 100)}% of users` : undefined} />
          <Stat label="Paying Pro" value={plans.pro} sub="Stripe not connected yet" />
          <Stat label="Comped Pro" value={plans.comped} />
          <Stat label="MRR" value={moneyShort(plans.pro * 900)} sub="At $9/mo" />
        </div>
      </section>

      <section className="card">
        <div className="section-head"><h2>Recent signups</h2><span className="muted" style={{ fontSize: 13 }}>latest 50</span></div>
        <div className="table-wrap">
          <table className="admin-table">
            <thead><tr><th>Email</th><th>Joined</th><th>Regrets</th><th>Last logged</th><th>Source</th></tr></thead>
            <tbody>
              {data.recent.map((u) => (
                <tr key={u.email}>
                  <td className="email">{u.email}{u.plan !== 'free' && <span className="pill">{u.plan}</span>}{u.waitlist && <span className="pill">waitlist</span>}</td>
                  <td>{when(u.createdAt)}</td>
                  <td>{u.regrets}</td>
                  <td>{when(u.lastRegret)}</td>
                  <td>{u.source ?? 'direct'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card admin-split">
        <div>
          <h2 className="admin-h" style={{ marginTop: 0 }}>Where signups come from</h2>
          {data.sources.map((s) => <div className="row" key={s.source}><span className="grow">{s.source}</span><b>{s.n}</b></div>)}
        </div>
        <div>
          <h2 className="admin-h" style={{ marginTop: 0 }}>Top categories</h2>
          {data.categories.length === 0 && <p className="muted">No regrets yet.</p>}
          {data.categories.map((c) => <div className="row" key={c.category}><span className="grow">{c.category}</span><span className="muted">{moneyShort(c.cents)}</span><b style={{ minWidth: 28, textAlign: 'right' }}>{c.n}</b></div>)}
        </div>
      </section>
    </div>
  );
}
