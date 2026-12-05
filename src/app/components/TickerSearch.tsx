import { useEffect, useRef, useState } from 'react';
import type { TickerHit } from '../../shared';
import { api } from '../api';

// Ticker autocomplete. Used by "Request a stock" now and by the Pro any-ticker picker later.
// Waits for a pause in typing, then asks our server (which caches Tiingo's search).
export function TickerSearch({ value, onChange, onPick, onEnter, placeholder }: {
  value: string;
  onChange: (v: string) => void;
  onPick: (hit: TickerHit) => void;
  onEnter?: () => void;
  placeholder?: string;
}) {
  const [hits, setHits] = useState<TickerHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const picked = useRef(false);

  useEffect(() => {
    if (picked.current) { picked.current = false; return; }
    const q = value.trim();
    if (q.length < 1) { setHits([]); return; }
    let live = true;
    const t = window.setTimeout(() => {
      api<TickerHit[]>(`/search/tickers?q=${encodeURIComponent(q)}`)
        .then((h) => { if (live) { setHits(h); setActive(0); setOpen(true); } })
        .catch(() => live && setHits([]));
    }, 250);
    return () => { live = false; window.clearTimeout(t); };
  }, [value]);

  const pick = (h: TickerHit) => { picked.current = true; setOpen(false); setHits([]); onPick(h); };

  return (
    <div className="ticker-search">
      <input className="input" autoFocus maxLength={40} placeholder={placeholder} value={value}
        role="combobox" aria-expanded={open && hits.length > 0} aria-autocomplete="list" aria-controls="ticker-list"
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onFocus={() => hits.length && setOpen(true)}
        onKeyDown={(e) => {
          if (open && hits.length && e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
          else if (open && hits.length && e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (open && hits[active]) pick(hits[active]); else onEnter?.(); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {open && hits.length > 0 && (
        <ul className="ticker-list" id="ticker-list" role="listbox">
          {hits.map((h, i) => (
            <li key={h.ticker + h.kind} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(h); }} onMouseEnter={() => setActive(i)}>
              <span className="t">{h.ticker}</span><span className="n">{h.name}</span><span className="k">{h.kind}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
