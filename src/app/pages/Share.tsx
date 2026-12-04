import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { attribution, platform, track } from '../analytics';
import { useApp } from '../state';

// Public landing page for a shared regret receipt (regretfolio.com/r/<id>).
export function SharePage() {
  const { id = '' } = useParams();
  const { me } = useApp();
  useEffect(() => { track('landing_viewed', { ...attribution(), platform: platform() }); }, []);
  return (
    <div className="share-page">
      <h1>Someone's regrets, receipted.</h1>
      <p className="muted">This is what their regret purchases would be worth if they'd invested the money instead.</p>
      <img className="share-img" src={`/api/share/${encodeURIComponent(id)}/card.png`} alt="A RegretFolio regret receipt" />
      <Link className="btn btn-primary" to={me ? '/log' : '/login'}>{me ? 'Log a regret' : 'See what your regrets are worth'}</Link>
      <p className="disclaimer">Free. Hypothetical values based on historical prices. Not investment advice.</p>
    </div>
  );
}
