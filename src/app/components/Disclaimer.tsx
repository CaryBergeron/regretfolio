import { Link } from 'react-router-dom';
import { Logo } from './Icons';
import { ShareCta } from './ShareReceipt';

// Shown in the footer of every page.
export function Footer({ cta = false }: { cta?: boolean }) {
  return (
    <footer className="footer">
      <div className="footer-top">
        <div>
          <Link to="/" className="brand"><Logo /><span>Regret<span className="brand-accent">Folio</span></span></Link>
          <div className="footer-tag">See what your regrets are worth.</div>
        </div>
        <nav className="footer-links" aria-label="Footer">
          <Link to="/pro">Pro</Link>
          <Link to="/disclaimer">Disclaimer</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
          <a href="mailto:hello@regretfolio.com">Contact</a>
        </nav>
      </div>
      {cta && <ShareCta />}
      <p>RegretFolio shows hypothetical returns for entertainment and education only. Not investment advice. Past performance does not predict future results.</p>
      <div>© {new Date().getFullYear()} RegretFolio LLC</div>
    </footer>
  );
}

// Short line placed next to any hypothetical number.
export const Hypothetical = ({ style }: { style?: React.CSSProperties }) => (
  <div className="disclaimer" style={style}>Hypothetical value based on historical prices. Not a real holding. Not advice.</div>
);

// Always-visible banner on the dashboard. Not dismissible.
export const HypotheticalBanner = ({ style }: { style?: React.CSSProperties }) => (
  <div className="hypo-banner" role="note" style={style}>
    <b>Hypothetical only.</b> These numbers show what your money might be worth if you had invested it, using historical prices. You did not actually own these assets, and they ignore fees, taxes, and timing. This is not investment advice.
  </div>
);
