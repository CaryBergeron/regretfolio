import { Link } from 'react-router-dom';

// Shown in the footer of every page.
export function Footer() {
  return (
    <footer className="footer">
      RegretFolio shows hypothetical returns for entertainment and education only. Not investment advice. Past performance does not predict future results.
      {' '}<Link to="/disclaimer">Learn more</Link>
      {' · '}<Link to="/terms">Terms</Link>{' · '}<Link to="/privacy">Privacy</Link>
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
