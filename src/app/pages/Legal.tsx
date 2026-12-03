import { Link } from 'react-router-dom';
import { Footer } from '../components/Disclaimer';
import { Logo } from '../components/Icons';

// Placeholder until the final legal text is ready.
export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  return (
    <div className="shell">
      <header className="topbar"><div className="topbar-inner"><Link to="/" className="brand"><Logo />RegretFolio</Link></div></header>
      <main className="center-page" style={{ flex: 1 }}>
        <h1 className="big-title">{kind === 'terms' ? 'Terms of Service' : 'Privacy Policy'}</h1>
        <p className="lead">The full {kind === 'terms' ? 'terms' : 'privacy policy'} will be published here before RegretFolio opens to the public.</p>
        <p className="lead"><b>Not investment advice.</b> RegretFolio shows hypothetical returns calculated from historical closing prices. It does not buy, sell or hold any investments, and nothing on this site is financial advice. Past performance doesn't predict future results.</p>
      </main>
      <Footer />
    </div>
  );
}
