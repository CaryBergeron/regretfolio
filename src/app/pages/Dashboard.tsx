import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { DashboardData } from '../../shared';
import { api } from '../api';
import { track } from '../analytics';
import { useApp } from '../state';
import { HypotheticalBanner } from '../components/Disclaimer';
import { ProWaitlist } from '../components/ProWaitlist';
import { GapChart } from '../components/GapChart';
import { InstallPrompt } from '../components/InstallPrompt';
import { Flame } from '../components/Icons';
import { assetName, money, moneyShort, pct, pctText, shortDate, signedMoney } from '../format';
import { QuickLogCard } from './Log';
import { ShareReceipt } from '../components/ShareReceipt';
import { RegretList } from './Regrets';

const RANGES = ['1W', '1M', '3M', '1Y', 'ALL'];

export function Dashboard() {
  const [range, setRange] = useState('1Y');
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const location = useLocation();
  const { me } = useApp();
  const [viewed, setViewed] = useState(false);

  useEffect(() => {
    if (!data || viewed) return;
    const n = data.totals.count;
    track('dashboard_viewed', { regret_count_bucket: n === 0 ? '0' : n === 1 ? '1' : n <= 5 ? '2-5' : '6+', plan: me?.plan ?? 'free' });
    setViewed(true);
  }, [data]);

  useEffect(() => {
    let live = true;
    api<DashboardData>(`/dashboard?range=${range}`).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [range, location.state]);

  useEffect(() => {
    if (data && location.hash === '#share') setTimeout(() => document.getElementById('share')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [data, location.hash]);

  if (error) return <div className="card error">{error}</div>;
  if (!data) return <div className="card"><div className="skeleton" style={{ height: 220 }} /></div>;
  if (data.totals.count === 0) return <FirstRun />;

  const { totals, streak } = data;
  const gap = totals.worthCents - totals.spentCents;
  const gapPct = pct(totals.worthCents, totals.spentCents);

  return (
    <>
    <InstallPrompt />
    <div className="dash">
      <div className="col">
        <section className="card" style={{ paddingBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div className="hero-label">Your regrets would be worth</div>
              <div className="hero-value">{money(totals.worthCents)}</div>
              <div className="muted" style={{ fontSize: 15, marginTop: 6 }}>
                You spent <b style={{ color: 'var(--text)' }}>{moneyShort(totals.spentCents)}</b> on {totals.count} regret{totals.count === 1 ? '' : 's'}
                <span className="desktop-inline">
                  {' · '}<span className={gap >= 0 ? 'up' : 'down'} style={{ fontWeight: 700 }}>regret gap {signedMoney(gap)} ({gapPct.toFixed(1)}%)</span>
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', alignSelf: 'flex-start' }}>
              {streak.current > 0 ? <span className="pill"><Flame />{streak.current} regret-free day{streak.current === 1 ? '' : 's'}</span>
                : <span className="pill"><Flame />Streak starts tomorrow</span>}
              {streak.best > streak.current && <span className="muted" style={{ fontSize: 12 }}>Best: {streak.best}</span>}
            </div>
          </div>

          <div style={{ position: 'relative', marginTop: 16 }}>
            <div className="gap-box mobile-only">
              <div className="muted" style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em' }}>Your regret gap</div>
              <div className={gap >= 0 ? 'up' : 'down'} style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.02em' }}>{signedMoney(gap)}</div>
            </div>
            <GapChart series={data.series} height={window.innerWidth >= 900 ? 240 : 170} />
          </div>
          <div className="ranges" style={{ marginTop: 8 }} role="group" aria-label="Chart range">
            {RANGES.map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>)}
          </div>
          <div className="legend" style={{ marginTop: 10 }}>
            <span><span style={{ width: 14, height: 3, background: 'var(--accent)', borderRadius: 2 }} />If invested</span>
            <span><span style={{ width: 14, borderTop: '2px dashed var(--muted)' }} />What you spent</span>
          </div>
          {data.pricesAsOf && <div className="hint" style={{ marginTop: 6 }}>Prices as of {shortDate(data.pricesAsOf)} close.</div>}
          {Math.abs(gap) < 100 && (
            <div className="hint" style={{ marginTop: 6 }}>
              Your regret gap is what your regrets would be worth today minus what you spent. It's close to $0 because your regrets were bought at recent prices.
              It moves as markets do, or <Link to="/log" style={{ color: 'var(--accent)', fontWeight: 600 }}>backdate a purchase</Link> (More options › Date) to see how it would have done.
            </div>
          )}
          <HypotheticalBanner style={{ marginTop: 12 }} />
        </section>

        <div className="divider" />
        <section className="card">
          <div className="section-head"><h2>Recent regrets</h2><Link to="/regrets" className="link-btn">See all</Link></div>
          <RegretList rows={data.recent} />
        </section>
      </div>

      <aside className="col">
        <div className="desktop-only" style={{ display: 'block' }}><QuickLogCard /></div>
        <div className="divider" />
        <ShareReceipt data={data} />
        <section className="card">
          <div className="section-head"><h2>Shadow portfolio</h2><span className="muted" style={{ fontSize: 13 }}>spent → worth</span></div>
          {data.assets.map((a) => {
            const p = pct(a.worthCents, a.spentCents);
            return (
              <div className="row" key={a.asset}>
                <div className="badge" style={a.asset.length > 4 ? { fontSize: 9 } : undefined}>{a.asset}</div>
                <div className="grow"><div className="title">{assetName(a.asset)}</div><div className="sub">{moneyShort(a.spentCents)} spent</div></div>
                <div className="right"><div className="big">{money(a.worthCents)}</div><div className={p >= 0 ? 'up' : 'down'} style={{ fontSize: 13, fontWeight: 600 }}>{pctText(p)}</div></div>
              </div>
            );
          })}
        </section>
        <div className="upsell-wrap" style={{ padding: '0 16px' }}>
          <ProWaitlist />
        </div>
      </aside>
    </div>
    </>
  );
}

function FirstRun() {
  const navigate = useNavigate();
  const examples = [
    { label: '$6 latte', amount: '6', category: 'Coffee & snacks' },
    { label: '$40 takeout', amount: '40', category: 'Food & drink' },
    { label: '$120 gadget', amount: '120', category: 'Gadgets' },
    { label: '$75 bar tab', amount: '75', category: 'Nights out' }
  ];
  return (
    <div className="center-page" style={{ paddingTop: 12 }}>
      <div className="hero-label">Your regrets would be worth</div>
      <div className="hero-value" style={{ color: 'var(--faint)' }}>$0.00</div>
      <svg width="100%" height="110" viewBox="0 0 340 110" preserveAspectRatio="none" style={{ marginTop: 18, display: 'block' }} aria-hidden="true">
        <path d="M0,90 C60,88 100,70 150,72 S240,40 340,20" stroke="var(--faint)" strokeWidth="2" strokeDasharray="6 6" fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      <h1 className="big-title" style={{ marginTop: 22 }}>Every impulse buy has a price tag. Let's see yours.</h1>
      <p className="lead">Log something you wish you hadn't bought. We'll show what it would be worth if you'd invested it instead.</p>
      <div className="muted" style={{ fontSize: 13, fontWeight: 600, margin: '18px 0 10px' }}>Start with a classic</div>
      <div className="chips wrap">
        {examples.map((e) => (
          <button key={e.label} className="chip" onClick={() => navigate(`/log?amount=${e.amount}&category=${encodeURIComponent(e.category)}`)}>{e.label}</button>
        ))}
      </div>
      <Link to="/log" className="btn btn-primary btn-block" style={{ marginTop: 28 }}>Log your first regret</Link>
      <div className="disclaimer" style={{ textAlign: 'center', marginTop: 12 }}>Hypothetical, not investment advice.</div>
    </div>
  );
}
