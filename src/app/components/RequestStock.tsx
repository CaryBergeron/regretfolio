import { useState } from 'react';
import { ASSETS, type TickerHit } from '../../shared';
import { api } from '../api';
import { useApp } from '../state';
import { TickerSearch } from './TickerSearch';

// "Request a stock": collects tickers people want added (free and Pro).
// Suggestions resolve what they type to a real ticker; free text still works.
export function RequestStock({ style }: { style?: React.CSSProperties }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [hit, setHit] = useState<TickerHit | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => { setOpen(false); setValue(''); setHit(null); };
  const send = async (h: TickerHit | null = hit) => {
    const symbol = h ? h.ticker : value.trim();
    if (!symbol) return;
    if (ASSETS.some((a) => a.id === symbol.toUpperCase())) { toast(`${symbol.toUpperCase()} is already on the list. Pick it under Split.`); return; }
    setBusy(true);
    try {
      await api('/requests/stock', { method: 'POST', body: { symbol, name: h?.name, kind: h?.kind } });
      toast(`Thanks! We've noted ${h ? `${h.ticker} (${h.name})` : symbol.toUpperCase()}.`);
      close();
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  if (!open) return (
    <div className="request-stock" style={style}>
      Don't see your pick? <button type="button" className="link-btn" onClick={() => setOpen(true)}>Request a stock or coin</button>
    </div>
  );
  return (
    <div className="request-stock open" style={style}>
      <TickerSearch value={value} placeholder="Start typing, e.g. Costco or DOGE"
        onChange={(v) => { setValue(v); setHit(null); }}
        onPick={(h) => { setHit(h); setValue(`${h.ticker} · ${h.name}`); }}
        onEnter={() => send()} />
      <button type="button" className="btn btn-primary" disabled={busy || !value.trim()} onClick={() => send()}>Request</button>
      <button type="button" className="link-btn" onClick={close}>Cancel</button>
    </div>
  );
}
