import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';

// "Request a stock": collects tickers people want added (free and Pro).
export function RequestStock({ style }: { style?: React.CSSProperties }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const symbol = value.trim();
    if (!symbol) return;
    setBusy(true);
    try {
      await api('/requests/stock', { method: 'POST', body: { symbol } });
      toast(`Thanks! We've noted ${symbol.toUpperCase()}.`);
      setValue(''); setOpen(false);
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
      <input className="input" autoFocus maxLength={40} placeholder="Ticker or name, e.g. COST or Dogecoin" value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } if (e.key === 'Escape') setOpen(false); }} />
      <button type="button" className="btn btn-primary" disabled={busy || !value.trim()} onClick={send}>Request</button>
      <button type="button" className="link-btn" onClick={() => setOpen(false)}>Cancel</button>
    </div>
  );
}
