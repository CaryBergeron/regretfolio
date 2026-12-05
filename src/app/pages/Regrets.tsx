import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { REPEAT_LABEL, REPEAT_UNIT, type RegretRow } from '../../shared';
import { api } from '../api';
import { Hypothetical } from '../components/Disclaimer';
import { Pencil, Trash } from '../components/Icons';
import { money, moneyShort, shortDate } from '../format';
import { useApp } from '../state';

export function RegretList({ rows, onDelete, editable }: { rows: RegretRow[]; onDelete?: (id: string) => void; editable?: boolean }) {
  return (
    <div>
      {rows.map((g) => (
        <div className="row" key={g.id}>
          <div className="grow">
            <div className="title">{g.note || g.category}</div>
            <div className="sub">{g.repeat ? `${REPEAT_LABEL[g.repeat]} since ${shortDate(g.spentOn)}${g.endsOn ? ` until ${shortDate(g.endsOn)}` : ''}` : shortDate(g.spentOn)} · {g.category} · {g.assets.join(', ')}</div>
          </div>
          <div className="right">
            <div className="big">{money(g.worthCents)}</div>
            <div className="muted" style={{ fontSize: 13 }}>{g.repeat ? `${moneyShort(g.amountCents)}${REPEAT_UNIT[g.repeat]} · ${moneyShort(g.totalSpentCents)} spent` : `${moneyShort(g.amountCents)} spent`}</div>
          </div>
          {editable && (
            <Link className="icon-btn" to={`/log?edit=${g.id}`} aria-label={`Edit ${g.note || g.category} from ${shortDate(g.spentOn)}`}><Pencil /></Link>
          )}
          {onDelete && (
            <button className="icon-btn" aria-label={`Delete ${g.note || g.category} from ${shortDate(g.spentOn)}`} onClick={() => onDelete(g.id)}><Trash /></button>
          )}
        </div>
      ))}
    </div>
  );
}

export function RegretsPage() {
  const { toast } = useApp();
  const [rows, setRows] = useState<RegretRow[] | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => { api<RegretRow[]>('/regrets').then(setRows).catch(() => setRows([])); }, []);

  const del = async (id: string) => {
    if (pending !== id) { setPending(id); toast('Tap delete again to remove it.'); return; }
    await api(`/regrets/${id}`, { method: 'DELETE' });
    setRows((r) => r?.filter((x) => x.id !== id) ?? null);
    setPending(null);
    toast('Regret removed.');
  };

  return (
    <section className="card">
      <div className="section-head"><h1 style={{ fontSize: 22, fontWeight: 800 }}>All regrets</h1>
        {rows && <span className="muted" style={{ fontSize: 13 }}>{rows.length} total</span>}</div>
      {!rows ? <div className="skeleton" style={{ height: 200, marginTop: 12 }} /> :
        rows.length === 0 ? <p className="lead">Nothing logged yet. Lucky you.</p> :
          <RegretList rows={rows} onDelete={del} editable />}
      <Hypothetical style={{ marginTop: 12 }} />
    </section>
  );
}
