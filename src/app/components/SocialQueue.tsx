import { useEffect, useState } from 'react';
import { api } from '../api';
import { moneyShort } from '../format';
import {
  buildPost, fillTemplate, PLATFORM_NAMES, PLATFORMS, TEMPLATES, X_LIMIT, xLength, type CardFacts, type Platform,
} from '../../social';

// Owner queue for featured receipts: review, edit the caption, approve, and post to
// RegretFolio's Facebook, Instagram and X on a schedule.

type Result = { ok: boolean; id?: string; error?: string; at: string };
type Item = {
  id: number; shareId: string; status: string; facts: CardFacts; caption: string; tags: Record<Platform, string>;
  results: Partial<Record<Platform, Result>>; reviewedAt: string | null; postedAt: string | null; createdAt: string;
};
type Settings = { enabled: boolean; hours: number[]; platforms: Record<Platform, boolean> };
type Queue = { settings: Settings; configured: Record<Platform, boolean>; timeZone: string; nextSlot: string | null; items: Item[] };

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const STATUS: Record<string, string> = { pending: 'Needs review', approved: 'Queued', posting: 'Posting…', posted: 'Posted', failed: 'Failed', rejected: 'Rejected' };

export function SocialQueue() {
  const [q, setQ] = useState<Queue | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const load = () => api<Queue>('/admin/social').then(setQ).catch((e) => setErr((e as Error).message));
  useEffect(() => { load(); }, []);

  if (err) return <section className="card"><h2>Social auto-posting</h2><p className="error">{err}</p></section>;
  if (!q) return <section className="card"><div className="skeleton" style={{ height: 120 }} /></section>;

  const saveSettings = async (patch: Partial<Settings>) => {
    try { await api('/admin/social/settings', { method: 'POST', body: patch }); load(); }
    catch (e) { setErr((e as Error).message); }
  };
  const { settings, configured } = q;
  const open = q.items.filter((i) => !['posted', 'rejected'].includes(i.status));
  const done = q.items.filter((i) => ['posted', 'rejected'].includes(i.status));
  const queued = q.items.filter((i) => i.status === 'approved').length;
  const live = PLATFORMS.filter((p) => settings.platforms[p] && configured[p]);

  return (
    <section className="card">
      <div className="section-head"><h2>Social auto-posting</h2>
        <span className="muted" style={{ fontSize: 13 }}>{open.filter((i) => i.status === 'pending').length} to review · {queued} queued</span></div>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, margin: '8px 0 14px' }}>
        Receipts land here only when a user checks "Feature my receipt anonymously". Nothing posts until you approve it.
        With the schedule on, the oldest approved receipt posts at each chosen hour ({q.timeZone.replace('America/', '')} time).
      </p>

      <div className="social-settings">
        <label><input type="checkbox" checked={settings.enabled} onChange={(e) => saveSettings({ enabled: e.target.checked })} />
          <b>{settings.enabled ? 'Schedule on' : 'Schedule off'}</b></label>
        {PLATFORMS.map((p) => (
          <label key={p} title={configured[p] ? 'Connected' : 'Add its secrets in Cloudflare to connect (see SETUP.md)'}>
            <input type="checkbox" checked={settings.platforms[p]} onChange={(e) => saveSettings({ platforms: { ...settings.platforms, [p]: e.target.checked } })} />
            {PLATFORM_NAMES[p]} <span className={configured[p] ? 'pill' : 'muted'} style={{ fontSize: 11 }}>{configured[p] ? 'connected' : 'not connected'}</span>
          </label>
        ))}
      </div>
      <div style={{ marginTop: 10 }}>
        <div className="hint" style={{ marginBottom: 6 }}>Post at ({settings.hours.length} a day, up to 6):</div>
        <div className="hour-chips">
          {Array.from({ length: 24 }, (_, h) => h).filter((h) => h >= 6).map((h) => {
            const on = settings.hours.includes(h);
            return <button key={h} className={on ? 'on' : ''} onClick={() => saveSettings({ hours: on ? settings.hours.filter((x) => x !== h) : [...settings.hours, h] })}>{hourLabel(h)}</button>;
          })}
        </div>
      </div>
      <div className="hint" style={{ marginTop: 8 }}>
        {!settings.enabled ? 'Schedule is off: approved receipts wait until you turn it on or press Post now.'
          : !live.length ? 'Schedule is on, but no platform is connected yet, so nothing will post.'
          : `Next slot: ${q.nextSlot ? new Date(q.nextSlot).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '—'} · posts to ${live.map((p) => PLATFORM_NAMES[p]).join(', ')}${queued ? '' : ' (queue is empty)'}`}
      </div>

      {open.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No receipts waiting.</p>}
      {open.map((i) => <QueueItem key={i.id} item={i} live={live} onChange={load} />)}

      {done.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <button className="link-btn" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} posted and rejected ({done.length})</button>
          {showDone && done.map((i) => <QueueItem key={i.id} item={i} live={live} onChange={load} />)}
        </div>
      )}
    </section>
  );
}

function QueueItem({ item, live, onChange }: { item: Item; live: Platform[]; onChange: () => void }) {
  const [caption, setCaption] = useState(item.caption);
  const [tags, setTags] = useState(item.tags);
  const [tpl, setTpl] = useState(-1);
  const [view, setView] = useState<Platform>('instagram');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const locked = item.status === 'posted' || item.status === 'posting';
  const dirty = caption !== item.caption || PLATFORMS.some((p) => tags[p] !== item.tags[p]);
  const xText = buildPost('x', caption, tags.x);
  const xLen = xLength(xText);

  const send = async (action?: string) => {
    setBusy(true); setMsg(null);
    try { await api(`/admin/social/${item.id}`, { method: 'POST', body: { action, caption, tags } }); onChange(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };
  const postNow = async () => {
    if (!confirm(`Post this receipt now to ${live.map((p) => PLATFORM_NAMES[p]).join(', ')}? This is public.`)) return;
    setBusy(true); setMsg(null);
    try {
      if (dirty) await api(`/admin/social/${item.id}`, { method: 'POST', body: { caption, tags } });
      const r = await api<{ ok: boolean }>(`/admin/social/${item.id}/post`, { method: 'POST', body: {} });
      setMsg({ ok: r.ok, text: r.ok ? 'Posted.' : 'Some platforms failed. See below.' });
      onChange();
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };
  const nextTemplate = () => { const n = (tpl + 1) % TEMPLATES.length; setTpl(n); setCaption(fillTemplate(TEMPLATES[n].text, item.facts)); };

  return (
    <div className="social-item">
      <a href={`/api/share/${item.shareId}/card.png`} target="_blank" rel="noreferrer"><img src={`/api/share/${item.shareId}/card.png`} alt="Receipt card" loading="lazy" /></a>
      <div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
          <span className="pill">{STATUS[item.status] ?? item.status}</span>
          <span className="muted">{moneyShort(item.facts.spentCents)} spent → {moneyShort(item.facts.worthCents)} · {item.facts.count} regrets · {item.facts.topCategory ?? '—'} · {item.facts.bestAsset ?? '—'}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
          <span className="hint">Caption (disclaimer, link and hashtags are added per platform)</span>
          {!locked && <button className="link-btn" onClick={nextTemplate}>Try {tpl < 0 ? 'a template' : `"${TEMPLATES[(tpl + 1) % TEMPLATES.length].name}"`}</button>}
        </div>
        <textarea value={caption} disabled={locked} onChange={(e) => setCaption(e.target.value)} />
        <div className="social-tags">
          {PLATFORMS.map((p) => (
            <label key={p} style={{ display: 'contents' }}>
              <span className="muted">{PLATFORM_NAMES[p]}</span>
              <input value={tags[p]} disabled={locked} onChange={(e) => setTags({ ...tags, [p]: e.target.value })} />
            </label>
          ))}
        </div>
        <div className="social-actions">
          <span className="hint">Preview:</span>
          {PLATFORMS.map((p) => <button key={p} className={`btn btn-sm ${view === p ? 'btn-primary' : 'btn-outline'}`} onClick={() => setView(p)}>{PLATFORM_NAMES[p]}</button>)}
          <span className={xLen > X_LIMIT ? 'error' : 'hint'}>X: {xLen}/{X_LIMIT}</span>
        </div>
        <div className="social-preview">{buildPost(view, caption, tags[view])}</div>

        {Object.keys(item.results).length > 0 && (
          <div style={{ marginTop: 8, fontSize: 13 }}>
            {PLATFORMS.filter((p) => item.results[p]).map((p) => {
              const r = item.results[p]!;
              return <div key={p} className={r.ok ? 'hint' : 'error'}>{PLATFORM_NAMES[p]}: {r.ok ? `posted (${r.id})` : r.error}</div>;
            })}
          </div>
        )}

        {!locked && (
          <div className="social-actions">
            {item.status === 'pending' && <button className="btn btn-sm btn-primary" disabled={busy || xLen > X_LIMIT} onClick={() => send('approve')}>Approve</button>}
            {(item.status === 'approved' || item.status === 'failed') && live.length > 0 &&
              <button className="btn btn-sm btn-primary" disabled={busy || xLen > X_LIMIT} onClick={postNow}>{item.status === 'failed' ? 'Retry failed' : 'Post now'}</button>}
            {dirty && <button className="btn btn-sm btn-outline" disabled={busy} onClick={() => send()}>Save</button>}
            {item.status === 'approved' && <button className="btn btn-sm btn-outline" disabled={busy} onClick={() => send('unapprove')}>Back to review</button>}
            {item.status !== 'rejected' && <button className="btn btn-sm btn-outline" disabled={busy} onClick={() => send('reject')}>Reject</button>}
            {item.status === 'rejected' && <button className="btn btn-sm btn-outline" disabled={busy} onClick={() => send('unapprove')}>Restore</button>}
          </div>
        )}
        {msg && <div className={msg.ok ? 'hint' : 'error'} style={{ marginTop: 6 }}>{msg.text}</div>}
      </div>
    </div>
  );
}
