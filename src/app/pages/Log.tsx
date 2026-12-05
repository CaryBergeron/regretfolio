import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ASSETS, ASSET_GROUPS, CATEGORIES, PRO_REPEATS, REPEATS, REPEAT_SHORT, REPEAT_UNIT, type AssetId, type Mix, type Repeat } from '../../shared';
import { api } from '../api';
import { Hypothetical } from '../components/Disclaimer';
import { RequestStock } from '../components/RequestStock';
import { Chevron, Close, Trash } from '../components/Icons';
import { rebalance } from '../mix';
import { assetLabel, money, moneyShort, parseDollars, pct, pctText, shortDate, todayLocal } from '../format';
import { useApp } from '../state';

const mixText = (mix: Mix) => mix.map((m) => `${m.asset} ${m.pct}%`).join(' · ');

function evenSplit(assets: AssetId[]): Mix {
  const base = Math.floor(100 / assets.length);
  return assets.map((asset, i) => ({ asset, pct: i === 0 ? 100 - base * (assets.length - 1) : base }));
}

// Shared submit logic for the full log screen and the desktop quick-log card.
export function useLogRegret() {
  const { toast } = useApp();
  const navigate = useNavigate();
  return async (input: { amountCents: number; spentOn: string; category: string; note: string; mix: Mix; saveMix: boolean; repeat?: Repeat | null; endsOn?: string | null }) => {
    // Assets slid down to 0% are simply left out.
    await api('/regrets', { method: 'POST', body: { ...input, mix: input.mix.filter((m) => m.pct > 0) } });
    toast(`Logged ${moneyShort(input.amountCents)}. The next one goes in the market.`);
    navigate('/', { state: { refresh: Date.now() } });
  };
}

type EditRegret = { id: string; amountCents: number; spentOn: string; category: string; note: string; repeat: Repeat | null; endsOn: string | null; mix: Mix };

export function LogPage() {
  const { me, toast } = useApp();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const submit = useLogRegret();
  const editId = params.get('edit');
  const [loaded, setLoaded] = useState(!editId);

  const [amount, setAmount] = useState(params.get('amount') ?? '');
  const [category, setCategory] = useState<string>(params.get('category') ?? CATEGORIES[0]);
  const [more, setMore] = useState(false);
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [mix, setMix] = useState<Mix>(me?.usualMix ?? evenSplit(['BTC', 'NVDA']));
  const [saveMix, setSaveMix] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [previewSpent, setPreviewSpent] = useState<number | null>(null);
  // Subscriptions repeat monthly by default. Daily/weekday/weekly habits are Pro.
  const [repeat, setRepeat] = useState<Repeat | null>(category === 'Subscriptions' ? 'monthly' : null);
  const [stillPaying, setStillPaying] = useState(true);
  const [endsOn, setEndsOn] = useState(todayLocal());
  const [proNote, setProNote] = useState(false);
  const pickCategory = (c: string) => {
    setCategory(c);
    if (c === 'Subscriptions' && !repeat) setRepeat('monthly');
    else if (c !== 'Subscriptions' && category === 'Subscriptions' && repeat === 'monthly') setRepeat(null);
  };
  const pickRepeat = (r: Repeat | null) => {
    if (r && PRO_REPEATS.includes(r) && !me?.proAccess) { setProNote(true); return; }
    setProNote(false); setRepeat(r);
  };

  // Editing: load the regret and open the full form (split, date and note visible).
  useEffect(() => {
    if (!editId) return;
    api<EditRegret>(`/regrets/${editId}`).then((r) => {
      setAmount((r.amountCents / 100).toFixed(2).replace(/\.00$/, ''));
      setCategory(r.category); setNote(r.note); setDate(r.spentOn); setMix(r.mix); setRepeat(r.repeat);
      setStillPaying(!r.endsOn); if (r.endsOn) setEndsOn(r.endsOn);
      setMore(true); setLoaded(true);
    }).catch(() => { toast('That regret is gone.'); navigate('/regrets', { replace: true }); });
  }, [editId]);
  const monthly = !!repeat;   // any repeating regret
  const sub = category === 'Subscriptions';
  const repeatBody = repeat ? { repeat, endsOn: stillPaying ? null : endsOn } : { repeat: null, endsOn: null };

  const touch = typeof window !== 'undefined' && !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const cents = parseDollars(amount);
  const total = mix.reduce((s, m) => s + m.pct, 0);
  const mixOk = total === 100 && mix.some((m) => m.pct > 0);
  const backdated = date < todayLocal();

  // Show what a backdated purchase would be worth now.
  useEffect(() => {
    setPreview(null); setPreviewSpent(null);
    if (!cents || !mixOk || !backdated) return;
    const t = window.setTimeout(() => {
      api<{ worthCents: number; spentCents: number }>('/preview', { method: 'POST', body: { amountCents: cents, spentOn: date, mix: mix.filter((m) => m.pct > 0), ...repeatBody } })
        .then((r) => { setPreview(r.worthCents); setPreviewSpent(r.spentCents); }).catch(() => {});
    }, 400);
    return () => window.clearTimeout(t);
  }, [cents, date, mixOk, backdated, JSON.stringify(mix), JSON.stringify(repeatBody)]);

  const press = (k: string) => {
    setError(null);
    if (k === '⌫') return setAmount((a) => a.slice(0, -1));
    setAmount((a) => {
      if (k === '.' && a.includes('.')) return a;
      if (a.includes('.') && a.split('.')[1].length >= 2) return a;
      const next = a === '0' && k !== '.' ? k : a + k;
      return next.replace(/^\./, '0.').slice(0, 9);
    });
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cents) return setError('Enter how much you spent.');
    if (!mixOk) return setError('The split must add up to 100%.');
    setBusy(true); setError(null);
    if (monthly && !stillPaying && endsOn < date) { setBusy(false); return setError('The cancel date must be after the start date.'); }
    try {
      if (editId) {
        await api(`/regrets/${editId}`, { method: 'PUT', body: { amountCents: cents, spentOn: date, category, note, mix: mix.filter((m) => m.pct > 0), ...repeatBody } });
        toast('Regret updated.');
        navigate('/regrets', { replace: true, state: { refresh: Date.now() } });
      } else await submit({ amountCents: cents, spentOn: date, category, note, mix, saveMix: more && saveMix, ...repeatBody });
    }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };

  const unused = ASSETS.filter((a) => !mix.some((m) => m.asset === a.id));
  const display = amount ? `$${amount}` : '';

  return (
    <form className="sheet" onSubmit={onSubmit}>
      <div className="sheet-head">
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => navigate(-1)}><Close /></button>
        <h1 style={{ fontSize: 16, fontWeight: 700 }}>{editId ? 'Edit regret' : 'Log a regret'}</h1>
        <div style={{ width: 44 }} />
      </div>

      <div style={{ padding: '10px 20px 0', textAlign: 'center' }}>
        <label htmlFor="amount" className="muted" style={{ fontSize: 14, fontWeight: 500 }}>How much did you spend?</label>
        <input id="amount" className="amount-input" inputMode={touch && !more ? 'none' : 'decimal'} autoComplete="off" placeholder="$0"
          value={display} onChange={(e) => { setError(null); setAmount(e.target.value.replace(/[^0-9.]/g, '').slice(0, 9)); }} />
      </div>

      <div className="chips" style={{ padding: '6px 20px 0' }} role="group" aria-label="Category">
        {CATEGORIES.map((c) => (
          <button type="button" key={c} className="chip" aria-pressed={category === c} onClick={() => pickCategory(c)}>{c}</button>
        ))}
      </div>

      {(sub || more || repeat) && (
        <div className="subbox" style={{ margin: '14px 20px 0' }}>
          <div className="muted" style={{ fontSize: 13, fontWeight: 600 }}>{sub ? 'How often it charges you' : 'Does it repeat?'}</div>
          <div className="chips repeat-chips" role="group" aria-label="Repeats">
            <button type="button" className="chip" aria-pressed={!repeat} onClick={() => pickRepeat(null)}>Once</button>
            {REPEATS.map((r) => (
              <button type="button" key={r} className="chip" aria-pressed={repeat === r} onClick={() => pickRepeat(r)}>
                {REPEAT_SHORT[r]}
                {PRO_REPEATS.includes(r) && !me?.proAccess && <span className="pill pill-pro">Pro</span>}
              </button>
            ))}
          </div>
          {proNote && <div className="hint">Daily and weekly habits are part of Pro: log "coffee every weekday" once and every cup is counted. <Link to="/pro" style={{ color: 'var(--accent)', fontWeight: 600 }}>See Pro</Link></div>}
          {monthly && (
            <>
              <div className="sub-row">
                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="sub-start">{sub ? 'Started paying' : 'Started'}</label>
                  <input id="sub-start" className="input" type="date" min="2018-01-01" max={todayLocal()} value={date}
                    onChange={(e) => setDate(e.target.value || todayLocal())} />
                </div>
                {!stillPaying && (
                  <div className="field" style={{ flex: 1 }}>
                    <label htmlFor="sub-end">{sub ? 'Cancelled on' : 'Stopped on'}</label>
                    <input id="sub-end" className="input" type="date" min={date} max={todayLocal()} value={endsOn}
                      onChange={(e) => setEndsOn(e.target.value || todayLocal())} />
                  </div>
                )}
              </div>
              <label className="check"><input type="checkbox" checked={stillPaying} onChange={(e) => setStillPaying(e.target.checked)} />{sub ? 'Still paying' : 'Still doing it'}</label>
              {cents && preview != null && previewSpent != null && (
                <div className="preview" style={{ marginTop: 4 }}>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {Math.max(1, Math.round(previewSpent / cents))} payments of {moneyShort(cents)} = {moneyShort(previewSpent)}. Invested each time instead, it'd be worth
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-.02em', marginTop: 2 }}>
                    {money(preview)}{' '}
                    <span style={{ fontSize: 14, fontWeight: 600 }} className={preview >= previewSpent ? 'up' : 'down'}>{pctText(pct(preview, previewSpent))}</span>
                  </div>
                  <Hypothetical style={{ fontSize: 11, marginTop: 4 }} />
                </div>
              )}
              {!backdated && <div className="hint">Pick when it started to count {repeat === 'monthly' ? 'every month' : repeat === 'weekly' ? 'every week' : 'every day'} since.</div>}
            </>
          )}
        </div>
      )}

      {!more && (
        <div className="mixbox" style={{ margin: '16px 20px 0' }}>
          <div style={{ flex: 1 }}>
            <div className="muted" style={{ fontSize: 12 }}>Into your usual mix</div>
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{mixText(mix)}</div>
          </div>
          <button type="button" className="link-btn" onClick={() => setMore(true)}>Change</button>
        </div>
      )}
      {!more && <RequestStock style={{ margin: '8px 20px 0' }} />}

      {more && (
        <div style={{ padding: '16px 20px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field">
            <label htmlFor="note">Note</label>
            <input id="note" className="input" maxLength={120} placeholder="Stadium beers + nachos" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="date">Date</label>
            <input id="date" className="input" type="date" min="2018-01-01" max={todayLocal()} value={date}
              onChange={(e) => setDate(e.target.value || todayLocal())} />
            <div className="hint">Backdate it. We use that day's closing prices.</div>
          </div>
          <div>
            <div className="section-head">
              <span style={{ fontSize: 13, fontWeight: 600 }} className="muted">Split</span>
              <span style={{ display: 'flex', gap: 12 }}>
                {mix.length > 1 && <button type="button" className="link-btn" onClick={() => setMix(evenSplit(mix.map((m) => m.asset)))}>Even</button>}
                {unused.length > 0 && (
                  <button type="button" className="link-btn" onClick={() => setMix(evenSplit([...mix.map((m) => m.asset), unused[0].id]))}>+ Add asset</button>
                )}
              </span>
            </div>
            {mix.map((m, i) => {
              const slice = cents ? Math.round((cents * m.pct) / 100) : 0;
              return (
                <div className="split-row" key={m.asset}>
                  <div className="split-head">
                    <label className="sr-only" htmlFor={`asset-${i}`}>Asset {i + 1}</label>
                    <select id={`asset-${i}`} className="select" value={m.asset}
                      onChange={(e) => setMix(mix.map((x, j) => (j === i ? { ...x, asset: e.target.value as AssetId } : x)))}>
                      {ASSET_GROUPS.map((g) => {
                        const opts = ASSETS.filter((a) => a.group === g && (a.id === m.asset || !mix.some((x) => x.asset === a.id)));
                        return opts.length ? <optgroup key={g} label={g}>{opts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</optgroup> : null;
                      })}
                    </select>
                    <span>{m.pct}% · {money(slice)}</span>
                    {mix.length > 1 && (
                      <button type="button" className="icon-btn" aria-label={`Remove ${assetLabel(m.asset)}`}
                        onClick={() => setMix(evenSplit(mix.filter((_, j) => j !== i).map((x) => x.asset)))}><Trash /></button>
                    )}
                  </div>
                  {mix.length > 1 && (
                    <>
                      <label className="sr-only" htmlFor={`pct-${i}`}>{assetLabel(m.asset)} percent</label>
                      <input id={`pct-${i}`} type="range" min={0} max={100} value={m.pct}
                        onChange={(e) => setMix(rebalance(mix, i, Number(e.target.value)))} />
                    </>
                  )}
                </div>
              );
            })}
            <RequestStock style={{ marginTop: 6 }} />
            {total !== 100 && <div className="error" style={{ marginTop: 8 }}>Adds up to {total}%. Make it 100%.</div>}
            {!editId && (
              <label className="check" style={{ marginTop: 4 }}>
                <input type="checkbox" checked={saveMix} onChange={(e) => setSaveMix(e.target.checked)} />Make this my usual mix
              </label>
            )}
          </div>
          {!monthly && backdated && cents && preview != null && (
            <div className="preview">
              <div className="muted" style={{ fontSize: 13 }}>If you'd bought on {shortDate(date)}, it'd be worth</div>
              <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-.02em', marginTop: 2 }}>
                {money(preview)}{' '}
                <span style={{ fontSize: 14, fontWeight: 600 }} className={preview >= cents ? 'up' : 'down'}>{pctText(pct(preview, cents))}</span>
              </div>
              <Hypothetical style={{ fontSize: 11, marginTop: 4 }} />
            </div>
          )}
        </div>
      )}

      {!more && (
        <div className="keypad" style={{ padding: '16px 20px 0' }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => (
            <button type="button" key={k} aria-label={k === '⌫' ? 'Delete' : k} onClick={() => press(k)}>{k}</button>
          ))}
        </div>
      )}

      <div style={{ padding: '14px 20px 0' }}>
        {error && <div className="error" role="alert" style={{ marginBottom: 10 }}>{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {editId ? (busy ? 'Saving…' : 'Save changes') : busy ? 'Logging…' : cents ? (repeat ? `Log ${moneyShort(cents)}${REPEAT_UNIT[repeat]} ${sub ? 'subscription' : 'habit'}` : `Log ${moneyShort(cents)} regret`) : 'Log regret'}
        </button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 20px 20px' }}>
        <button type="button" className="link-btn" style={{ color: 'var(--muted)' }} onClick={() => setMore(!more)} aria-expanded={more}>
          {more ? 'Fewer options' : 'More options'}<Chevron open={more} />
        </button>
        {!more && <span className="hint">Today · note, date, split</span>}
      </div>
    </form>
  );
}

// Compact version for the desktop dashboard sidebar.
export function QuickLogCard() {
  const { me } = useApp();
  const submit = useLogRegret();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mix = useMemo(() => me?.usualMix ?? evenSplit(['BTC', 'NVDA']), [me]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseDollars(amount);
    if (!cents) return setError('Enter how much you spent.');
    setBusy(true); setError(null);
    try { await submit({ amountCents: cents, spentOn: todayLocal(), category, note: '', mix, saveMix: false }); setAmount(''); }
    catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  return (
    <form className="card" onSubmit={onSubmit}>
      <h2 style={{ fontSize: 18, fontWeight: 700 }}>Quick log</h2>
      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <label htmlFor="qa" className="sr-only">Amount</label>
        <input id="qa" className="input" inputMode="decimal" placeholder="$0" value={amount}
          onChange={(e) => setAmount(e.target.value)} style={{ flex: 1, minWidth: 0, fontSize: 18, fontWeight: 700 }} />
        <button className="btn btn-primary" disabled={busy}>Log</button>
      </div>
      <div className="chips wrap" style={{ marginTop: 12 }} role="group" aria-label="Category">
        {CATEGORIES.slice(0, 6).map((c) => (
          <button type="button" key={c} className="chip" style={{ height: 36, fontSize: 13, padding: '0 12px' }}
            aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
        ))}
      </div>
      {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
      <div className="muted" style={{ fontSize: 13, marginTop: 12 }}>
        Into your usual mix: {mixText(mix)} · <Link to="/log" style={{ color: 'var(--accent)', fontWeight: 600 }}>More options</Link>
      </div>
    </form>
  );
}
