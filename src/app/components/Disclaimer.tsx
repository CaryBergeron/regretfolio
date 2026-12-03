import { Link } from 'react-router-dom';

// Shown in the footer of every page.
export function Footer() {
  return (
    <footer className="footer">
      RegretFolio shows hypothetical returns using historical prices. Not investment advice. Past performance doesn't predict future results.
      {' · '}<Link to="/terms">Terms</Link>{' · '}<Link to="/privacy">Privacy</Link>
    </footer>
  );
}

// Short line placed next to any hypothetical number.
export const Hypothetical = ({ style }: { style?: React.CSSProperties }) => (
  <div className="disclaimer" style={style}>Hypothetical value, not investment advice.</div>
);
