import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PRO_PRICING, type AdminStats } from '../../shared';
import { api, ApiError } from '../api';
import { moneyShort } from '../format';
import { useApp } from '../state';
import { SocialQueue } from '../components/SocialQueue';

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
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const { toast } = useApp();
  const load = () => api<AdminStats>('/admin/stats').then(setData).catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'notfound' : (e as Error).message));
  useEffect(() => { document.title = 'Admin · RegretFolio'; load(); }, []);

  if (error === 'notfound') return <section className="card"><h1 style={{ fontSize: 22, fontWeight: 800 }}>Page not found</h1><p className="lead"><Link to="/">Back to your dashboard</Link></p></section>;
  if (error) return <section className="card"><p className="error">{error}</p></section>;
  if (!data) return <section className="card"><div className="skeleton" style={{ height: 320 }} /></section>;

  // Give (or take back) free Pro. Two taps to remove, so it isn't done by accident.
  const comp = async (id: string, on: boolean, email: string) => {
    if (!on && confirmRemove !== id) { setConfirmRemove(id); toast(`Tap Remove again to take Pro away from ${email}.`); return; }
    setConfirmRemove(null);
    try { await api('/admin/comp', { method: 'POST', body: { userId: id, comp: on } }); toast(on ? `${email} now has Pro.` : `${email} is back on free.`); load(); }
    catch (e) { toast((e as Error).message); }
  };
  // Open the app as this user, read-only, to see exactly what they see.
  const viewAs = async (id: string) => {
    await api('/admin/view-as', { method: 'POST', body: { userId: id } });
    window.location.href = '/';
  };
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

        <h2 className="admin-h">Sharing</h2>
        <div className="stats">
          <Stat label="Share taps" value={data.shares.taps.n} sub={`${data.shares.taps.d7} in 7 days · ${data.shares.sharers} people`} />
          <Stat label="Actually posted" value={data.shares.previewedLinks} sub="links fetched by Facebook, iMessage, etc." />
          <Stat label="Link clicks" value={data.shares.visits.n} sub={`${data.shares.visits.d7} in 7 days`} />
          <Stat label="Signups from shares" value={data.shares.signups} sub={data.shares.visits.n ? `${Math.round((data.shares.signups / data.shares.visits.n) * 100)}% of clicks` : undefined} />
        </div>
        {(data.shares.byChannel.length > 0 || data.shares.previewsBy.length > 0) && (
          <div className="admin-split" style={{ marginTop: 12 }}>
            <div>
              <div className="hint" style={{ marginBottom: 4 }}>Taps by button</div>
              {data.shares.byChannel.map((c) => <div className="row" key={c.channel}><span className="grow">{CHANNEL_NAMES[c.channel] ?? c.channel}</span>{c.completed > 0 && <span className="muted">{c.completed} confirmed</span>}<b style={{ minWidth: 28, textAlign: 'right' }}>{c.n}</b></div>)}
            </div>
            <div>
              <div className="hint" style={{ marginBottom: 4 }}>Link previews by app</div>
              {data.shares.previewsBy.map((p) => <div className="row" key={p.agent}><span className="grow">{CHANNEL_NAMES[p.agent] ?? p.agent}</span><b>{p.n}</b></div>)}
            </div>
          </div>
        )}
        <div className="hint" style={{ marginTop: 8 }}>
          A tap means the share window opened. "Actually posted" counts links that Facebook, iMessage, X and similar apps fetched to build a preview, which happens once the link is pasted into a post or chat. "Confirmed" means the phone's share sheet reported success.
        </div>

        <h2 className="admin-h">Plans</h2>
        <div className="stats">
          <Stat label="Pro waitlist" value={plans.waitlist} sub={users.total ? `${Math.round((plans.waitlist / users.total) * 100)}% of users` : undefined} />
          <Stat label="Paying Pro" value={plans.pro} sub="Stripe not connected yet" />
          <Stat label="Comped Pro (free)" value={plans.comped} sub={plans.comped ? `${data.compedUsers.length} account${data.compedUsers.length === 1 ? '' : 's'} below` : 'Use Comp Pro on a signup'} />
          <Stat label="MRR" value={moneyShort(Math.round(plans.pro * PRO_PRICING.monthly * 100))} sub={`At $${PRO_PRICING.monthly}/mo`} />
        </div>
      </section>

      <SocialQueue />

      {data.compedUsers.length > 0 && (
        <section className="card">
          <div className="section-head"><h2>Comped Pro accounts</h2><span className="muted" style={{ fontSize: 13 }}>{data.compedUsers.length} total</span></div>
          {data.compedUsers.map((u) => (
            <div className="row" key={u.id}>
              <span className="grow email">{u.email}</span>
              <span className="muted" style={{ fontSize: 13 }}>{u.since ? `since ${when(u.since)}` : ''}</span>
              <button className="link-btn" style={{ marginLeft: 12, color: 'var(--muted)' }} onClick={() => comp(u.id, false, u.email)}>Remove</button>
            </div>
          ))}
        </section>
      )}

      <WaitlistCard data={data} onChange={load} />

      <section className="card">
        <div className="section-head"><h2>Recent signups</h2><span className="muted" style={{ fontSize: 13 }}>latest 50</span></div>
        <div className="table-wrap">
          <table className="admin-table">
            <thead><tr><th>Email</th><th>Joined</th><th>Regrets</th><th>Last logged</th><th>Source</th><th /></tr></thead>
            <tbody>
              {data.recent.map((u) => (
                <tr key={u.email}>
                  <td className="email">{u.email}{u.plan !== 'free' && <span className="pill">{u.plan}</span>}{u.waitlist && <span className="pill">waitlist</span>}</td>
                  <td>{when(u.createdAt)}</td>
                  <td>{u.regrets}</td>
                  <td>{when(u.lastRegret)}</td>
                  <td>{u.source ?? 'direct'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="link-btn" onClick={() => viewAs(u.id)}>View as</button>
                    {!u.paying && (u.plan === 'free'
                      ? <button className="link-btn" style={{ marginLeft: 12 }} onClick={() => comp(u.id, true, u.email)}>Comp Pro</button>
                      : <button className="link-btn" style={{ marginLeft: 12, color: 'var(--muted)' }} onClick={() => comp(u.id, false, u.email)}>Remove Pro</button>)}
                  </td>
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
          <h2 className="admin-h" style={{ marginTop: 0 }}>Requested stocks</h2>
          {data.stockRequests.length === 0 && <p className="muted">No requests yet.</p>}
          {data.stockRequests.map((r) => <div className="row" key={r.symbol}><span className="grow"><b>{r.symbol}</b>{r.name && <span className="muted"> · {r.name}</span>}</span><span className="muted">{when(r.last)}</span><b style={{ minWidth: 28, textAlign: 'right' }}>{r.n}</b></div>)}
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

const CHANNEL_NAMES: Record<string, string> = {
  facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', x: 'X', threads: 'Threads', whatsapp: 'WhatsApp',
  reddit: 'Reddit', sms: 'Messages', email: 'Email', more: 'Share sheet', copy: 'Copy link', download: 'Download',
  imessage: 'iMessage', slack: 'Slack', discord: 'Discord', linkedin: 'LinkedIn', telegram: 'Telegram', search: 'Search engines', other: 'Other bots',
};

function WaitlistCard({ data, onChange }: { data: AdminStats; onChange: () => void }) {
  const [size, setSize] = useState('20');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const waiting = data.waitlistEmails.filter((w) => !w.batch).length;

  const run = async (path: string, body: unknown, ok: (r: any) => string) => {
    setBusy(true); setMsg(null);
    try { const r = await api<any>(path, { method: 'POST', body }); setMsg({ ok: true, text: ok(r) }); onChange(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };
  const csv = () => {
    const rows = 'email,joined_utc,batch\n' + data.waitlistEmails.map((w) => `${w.email},${w.joined},${w.batch ?? ''}`).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows], { type: 'text/csv' }));
    a.download = 'regretfolio-pro-waitlist.csv'; a.click();
  };

  return (
    <section className="card">
      <div className="section-head"><h2>Pro waitlist</h2>
        <span className="muted" style={{ fontSize: 13 }}>{data.waitlistEmails.length} total · {waiting} not emailed yet</span></div>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, margin: '8px 0 14px' }}>
        Everyone who joins is added to the <b>Pro waitlist</b> segment in Resend automatically. To email a few at a time,
        create a batch: it takes the oldest people not yet in a batch and puts them in their own Resend segment.
        Then in Resend, go to Broadcasts › Create, and pick that segment as the audience.
      </p>
      <div className="batch-row">
        <label htmlFor="batch-size" className="muted" style={{ fontSize: 13, fontWeight: 600 }}>Batch size</label>
        <input id="batch-size" className="input" type="number" min={1} max={500} value={size} onChange={(e) => setSize(e.target.value)} style={{ width: 90, height: 44 }} />
        <button className="btn btn-primary" style={{ height: 44 }} disabled={busy || !waiting}
          onClick={() => run('/admin/waitlist/batch', { size: Number(size) }, (r) => `Created Resend segment "${r.segment}" with ${r.count} people. Send a Broadcast to it in Resend.`)}>
          {busy ? 'Working…' : `Create batch of ${Math.min(Number(size) || 0, waiting)}`}
        </button>
      </div>
      {msg && <div className={msg.ok ? 'hint' : 'error'} style={{ marginTop: 10 }}>{msg.text}</div>}
      <div style={{ display: 'flex', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
        <a className="link-btn" href="https://resend.com/broadcasts" target="_blank" rel="noreferrer">Open Resend Broadcasts ↗</a>
        <button className="link-btn" disabled={busy} onClick={() => run('/admin/waitlist/sync', {}, (r) => `Synced ${r.synced} people to the "${r.segment}" segment.`)}>Re-sync everyone to Resend</button>
        {data.waitlistEmails.length > 0 && <button className="link-btn" onClick={csv}>Download CSV</button>}
      </div>
      {data.waitlistBatches.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <h2 className="admin-h" style={{ marginTop: 0 }}>Batches</h2>
          {data.waitlistBatches.map((b) => <div className="row" key={b.name}><span className="grow">{b.name}</span><span className="muted">{b.count} people</span></div>)}
        </div>
      )}
    </section>
  );
}
