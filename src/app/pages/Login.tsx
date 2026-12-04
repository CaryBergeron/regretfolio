import { useEffect, useState } from 'react';
import { attribution, platform, track } from '../analytics';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Footer } from '../components/Disclaimer';
import { Logo } from '../components/Icons';
import { ThemeToggle } from '../components/Layout';

export function LoginPage() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(() => { try { return localStorage.getItem('rf-agreed') === '1'; } catch { return false; } });
  const [error, setError] = useState<string | null>(params.get('error') === 'expired' ? 'That link expired or was already used. Send a new one.' : null);

  useEffect(() => { track('landing_viewed', { ...attribution(), platform: platform() }); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) { setError('Please check the box to agree before continuing.'); return; }
    try { localStorage.setItem('rf-agreed', '1'); } catch { /* private mode */ }
    setBusy(true); setError(null);
    try {
      const r = await api<{ ok: true; devLink?: string }>('/auth/request', { method: 'POST', body: { email, attribution: attribution() } });
      setSent(true); setDevLink(r.devLink ?? null);
      track('signup_started', { method: 'magic_link' });
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  return (
    <div className="shell">
      <header className="topbar"><div className="topbar-inner">
        <Link to="/" className="brand"><Logo /><span>Regret<span className="brand-accent">Folio</span></span></Link><div className="spacer" /><ThemeToggle />
      </div></header>
      <main className="center-page" style={{ flex: 1 }}>
        {!sent ? (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h1 className="big-title">See what your regrets are worth.</h1>
            <p className="lead" style={{ margin: 0 }}>Log the stuff you wish you hadn't bought. We'll show what that money would be worth in Bitcoin, NVIDIA, the S&amp;P 500 and more.</p>
            <div className="field" style={{ marginTop: 8 }}>
              <label htmlFor="email">Email</label>
              <input id="email" className="input" type="email" autoComplete="email" required placeholder="you@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <label className="agree">
              <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>I understand RegretFolio shows hypothetical returns for entertainment and education, is not investment advice, and I agree to the <Link to="/terms">Terms of Service</Link> and <Link to="/privacy">Privacy Policy</Link>.</span>
            </label>
            {error && <div className="error" role="alert">{error}</div>}
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
            <div className="hint">No password needed. New here? This creates your account.</div>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h1 className="big-title">Check your email</h1>
            <p className="lead" style={{ margin: 0 }}>We sent a sign-in link to <b>{email}</b>. It works once and expires in 20 minutes.</p>
            {devLink && <a className="btn btn-outline" href={devLink}>Dev mode: open sign-in link</a>}
            <button className="link-btn" onClick={() => setSent(false)}>Use a different email</button>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
