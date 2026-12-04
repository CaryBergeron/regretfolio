import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PRO_PRICING } from '../../shared';
import { api } from '../api';
import { useApp } from '../state';

const usd = (n: number) => `$${n.toFixed(2)}`;
const yearlySave = Math.round((1 - PRO_PRICING.yearly / (PRO_PRICING.monthly * 12)) * 100);

const COMPARE: [string, boolean | string, boolean | string][] = [
  ['Log unlimited regrets', true, true],
  ['14 starter investments: stocks, index funds, crypto, bonds, savings', true, true],
  ['Subscriptions counted month by month', true, true],
  ['Unlimited share cards and links', true, true],
  ['Any US stock, ETF or major coin', false, true],
  ['Recurring habits (daily or weekly) that compound automatically', false, true],
  ['Milestone alerts by email', false, true],
  ['Weekly regret report by email', false, true],
  ['Early access to new features', false, true],
];

const FAQ: [string, string][] = [
  ['When does Pro launch?', "Soon. Join the waitlist and you'll be first to know, with a founding-member price for your first year."],
  ['Can I cancel anytime?', 'Yes. Pro renews automatically each month or year until you cancel, and you can cancel in Settings in a couple of taps. You keep Pro until the end of the period you paid for.'],
  ['What happens to my regrets if I cancel?', "Nothing. Every regret you've logged stays, including ones using Pro-only investments. You just can't add new Pro-only investments."],
  ['Is this investment advice?', 'No. RegretFolio shows hypothetical returns from historical prices for entertainment and education. You never actually owned these assets.'],
];

export function ProPage() {
  const { me, refreshMe, toast } = useApp();
  const [yearly, setYearly] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = 'RegretFolio Pro'; window.scrollTo(0, 0); }, []);
  const joined = !!me?.proWaitlist;
  const isPro = me && me.plan !== 'free';

  const join = async () => {
    setBusy(true);
    try { await api('/me/waitlist', { method: 'POST', body: { join: true } }); await refreshMe(); toast("You're on the list. We'll email you when Pro launches."); }
    catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  const cta = isPro ? <div className="waitlist-done" style={{ justifyContent: 'center' }}>✓ You have Pro</div>
    : !me ? <Link to="/login" className="btn btn-primary btn-block">Sign up free, then join the waitlist</Link>
    : joined ? <div className="waitlist-done" style={{ justifyContent: 'center' }}>✓ You're on the waitlist</div>
    : <button className="btn btn-primary btn-block" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join the waitlist'}</button>;

  return (
    <div className="pro-page">
      <section className="pro-hero">
        <span className="pill">Pro · coming soon</span>
        <h1>Find out what every regret really cost you.</h1>
        <p className="lead">Pro turns RegretFolio into a running tally of your habits: any stock or coin you can think of, daily and weekly habits that add up on their own, alerts when a regret hits a milestone, and a report in your inbox every week.</p>
      </section>

      <section className="pro-grid">
        <div className="card pro-feature">
          <h2>Your weekly regret report</h2>
          <p className="muted">Every week: what your regrets "earned," your best and worst calls, and how your streak is going.</p>
          <div className="report-sample" aria-label="Sample weekly report">
            <div className="muted" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }}>Sample · Week of Dec 1</div>
            <div style={{ fontSize: 13, marginTop: 6 }}>Your regrets would have earned</div>
            <div className="up" style={{ fontSize: 26, fontWeight: 800 }}>+$38.20 this week</div>
            <div className="report-rows">
              <div><span>Biggest gainer</span><b>That $120 jacket → NVDA</b></div>
              <div><span>Worst call</span><b>Concert tickets → TSLA</b></div>
              <div><span>Regret-free streak</span><b>4 days</b></div>
            </div>
            <div className="disclaimer" style={{ fontSize: 10, marginTop: 8 }}>Hypothetical, not investment advice.</div>
          </div>
        </div>
        <div className="card pro-feature">
          <h2>Any stock, ETF or coin</h2>
          <p className="muted">Wish that DoorDash order had gone into Costco? Or that concert into Dogecoin? Search any US stock, ETF or major cryptocurrency, not just the starter list.</p>
        </div>
        <div className="card pro-feature">
          <h2>Recurring habits</h2>
          <p className="muted">Log it once: "$6 coffee every weekday since 2021" or "DoorDash every Friday." Every purchase is counted and invested on its own day, so the habit compounds automatically. (Monthly subscriptions stay free.)</p>
        </div>
        <div className="card pro-feature">
          <h2>Milestone alerts</h2>
          <p className="muted">Get an email when a regret crosses a line, like "Your 2022 DoorDash habit just passed $5,000 in NVDA." Pick the amounts you care about.</p>
        </div>
      </section>

      <section className="card">
        <h2 style={{ fontSize: 18, fontWeight: 800 }}>Free vs Pro</h2>
        <div className="table-wrap">
          <table className="compare">
            <thead><tr><th /><th>Free</th><th>Pro</th></tr></thead>
            <tbody>
              {COMPARE.map(([f, a, b]) => (
                <tr key={f}><td>{f}</td>
                  {[a, b].map((v, i) => <td key={i} className={v === true ? 'yes' : v === false ? 'no' : ''}>{v === true ? '✓' : v === false ? '—' : v}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card pro-price" id="pricing">
        <div className="segmented" role="group" aria-label="Billing" style={{ maxWidth: 340, margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
          <button aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
          <button aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly (save {yearlySave}%)</button>
        </div>
        <div className="price">
          {yearly ? <>{usd(PRO_PRICING.yearly)}<span>/year</span></> : <>{usd(PRO_PRICING.monthly)}<span>/month</span></>}
        </div>
        <div className="muted" style={{ fontSize: 13 }}>
          {yearly ? `That's ${usd(PRO_PRICING.yearly / 12)} a month, billed yearly.` : 'Billed monthly. Cancel anytime.'}
        </div>
        <div className="founding">Waitlist members get their first year for <b>{usd(PRO_PRICING.founding)}</b>.</div>
        <div style={{ maxWidth: 360, margin: '14px auto 0' }}>{cta}</div>
        <div className="disclaimer" style={{ marginTop: 10 }}>Renews automatically until you cancel. Prices in USD, plus any tax. See <Link to="/terms">Terms</Link>.</div>
      </section>

      <section className="card">
        <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>Questions</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} className="faq"><summary>{q}</summary><p className="muted">{a}</p></details>
        ))}
      </section>
    </div>
  );
}
