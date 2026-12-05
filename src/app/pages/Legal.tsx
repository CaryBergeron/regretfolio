import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Footer } from '../components/Disclaimer';
import { Logo } from '../components/Icons';
import { ThemeToggle } from '../components/Layout';
import { CONTACT_EMAIL, LEGAL, operator } from '../legal-info';
import { PRO_PRICING } from '../../shared';

export type LegalKind = 'terms' | 'privacy' | 'disclaimer';

const TITLES: Record<LegalKind, string> = {
  terms: 'Terms of Service',
  privacy: 'Privacy Policy',
  disclaimer: 'Disclaimer',
};

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
// "RegretFolio LLC, a Colorado limited liability company" once the LLC exists; plain "RegretFolio" until then.
const Operator = () => <b>{operator}</b>;
const OperatorDesc = () => <>{LEGAL.llcName ? <><b>{LEGAL.llcName}</b>, a Colorado limited liability company</> : <b>RegretFolio</b>}</>;
const ContactBlock = () => (
  <p><Operator />{LEGAL.mailingAddress && <><br />{LEGAL.mailingAddress}</>}<br /><Email /></p>
);

export function LegalPage({ kind }: { kind: LegalKind }) {
  useEffect(() => { document.title = `${TITLES[kind]} · RegretFolio`; window.scrollTo(0, 0); }, [kind]);
  return (
    <div className="shell">
      <header className="topbar"><div className="topbar-inner">
        <Link to="/" className="brand"><Logo /><span>Regret<span className="brand-accent">Folio</span></span></Link><div className="spacer" /><ThemeToggle />
      </div></header>
      <main className="legal" style={{ flex: 1 }}>
        <nav className="legal-nav" aria-label="Legal pages">
          {(Object.keys(TITLES) as LegalKind[]).map((k) => (
            <Link key={k} to={`/${k}`} aria-current={k === kind ? 'page' : undefined}>{TITLES[k]}</Link>
          ))}
        </nav>
        <h1>{TITLES[kind]}</h1>
        <p className="legal-date">{kind === 'disclaimer' ? 'Last updated' : 'Effective date'}: {LEGAL.effectiveDate}</p>
        {kind === 'terms' ? <Terms /> : kind === 'privacy' ? <Privacy /> : <DisclaimerText />}
      </main>
      <Footer />
    </div>
  );
}

const S = ({ title, children }: { title: string; children: ReactNode }) => (
  <section><h2>{title}</h2>{children}</section>
);

function Terms() {
  return (
    <>
      <p>These Terms are an agreement between you and <OperatorDesc /> ("we," "us"), which operates RegretFolio at regretfolio.com and related emails and services (the "Service"). By creating an account or using the Service, you agree to these Terms and our <Link to="/privacy">Privacy Policy</Link>. If you do not agree, do not use the Service.</p>

      <S title="1. What RegretFolio is">
        <p>RegretFolio lets you log purchases you regret and see what that money might be worth today if it had been invested in selected assets such as BTC, ETH, NVDA, TSLA, AAPL, and VOO. <b>All values are hypothetical and for entertainment and education only.</b> See section 6 and our <Link to="/disclaimer">Disclaimer</Link>.</p>
      </S>

      <S title="2. Eligibility and accounts">
        <ul>
          <li>You must be at least 18 and able to form a binding contract.</li>
          <li>Give accurate information and keep your login secure. You are responsible for activity on your account.</li>
          <li>One person per account. Do not create accounts to game the referral program.</li>
          <li>Tell us at <Email /> if you think your account was accessed without permission.</li>
        </ul>
      </S>

      <S title="3. Free and Pro plans">
        <ul>
          <li>The free plan includes core features we choose, and we may change them.</li>
          <li><b>Pro costs ${PRO_PRICING.monthly.toFixed(2)} per month or ${PRO_PRICING.yearly.toFixed(2)} per year</b> (plus any applicable tax) and is billed through Stripe. Promotional prices, such as a founding-member price, apply only for the period stated.</li>
          <li><b>Automatic renewal:</b> Pro renews every month or year, depending on the plan you choose, and your payment method is charged automatically until you cancel.</li>
          <li><b>Cancel anytime</b> in Settings, or by emailing <Email />. Cancellation takes effect at the end of the current billing period, and you keep Pro until then.</li>
          <li><b>Refunds:</b> payments are non-refundable except where required by law or at our discretion.</li>
          <li><b>Price changes:</b> we will give at least 30 days' notice by email before a price change affects you, and you can cancel before it takes effect.</li>
          <li>If a payment fails, we may downgrade your account to the free plan.</li>
        </ul>
      </S>

      <S title="4. Referral program">
        <ul>
          <li>When someone signs up through your referral link, they get one free month of Pro.</li>
          <li><b>You get one free month of Pro after that person makes their first paid Pro payment.</b></li>
          <li>You can earn up to 12 free months per calendar year. Free months are applied as account credit and have no cash value.</li>
          <li>Self-referrals, fake or duplicate accounts, paid ads bidding on our brand name, and spam are not allowed. We may withhold or reverse credits earned this way and close the accounts involved.</li>
          <li>We may change or end the referral program at any time. Credits already earned will be honored unless earned through abuse.</li>
        </ul>
      </S>

      <S title="5. Your content and share cards">
        <ul>
          <li>You own the entries and text you put into RegretFolio ("Your Content").</li>
          <li>You give us a limited license to store, process, and display Your Content to run the Service, including generating share cards you request.</li>
          <li>When you share a card publicly, you are responsible for what it shows. Do not post other people's private information.</li>
          <li>If you opt in to featuring a receipt, you give us a non-exclusive, royalty-free license to post that receipt image, with captions we write, on RegretFolio's social media accounts and to keep those posts up until you ask us to remove them.</li>
          <li>You may not use the Service to upload anything unlawful, harassing, infringing, or harmful.</li>
        </ul>
      </S>

      <S title="6. Not investment advice">
        <p>RegretFolio provides hypothetical calculations only. It is <b>not investment, financial, tax, or legal advice</b>, and nothing in the Service is a recommendation to buy, sell, or hold any asset. We are not a registered investment adviser or broker-dealer. Values use third-party historical prices, ignore fees, taxes, and other real-world costs, and may contain errors. Past performance does not predict future results. You are solely responsible for your own financial decisions.</p>
      </S>

      <S title="7. Third-party links, ads, and referral partners">
        <p>The Service may show ads and links to brokerages or other third parties, and we may earn a commission when you sign up with them. We do not control and are not responsible for third-party services, and your use of them is governed by their terms. We are not affiliated with or endorsed by any company whose asset appears in the Service.</p>
      </S>

      <S title="8. Acceptable use">
        <p>You agree not to:</p>
        <ul>
          <li>Scrape, copy, or resell the Service or its price data.</li>
          <li>Reverse engineer, disrupt, or overload the Service, or bypass security or rate limits.</li>
          <li>Use bots or automation to create accounts or earn referrals.</li>
          <li>Use the Service for anything illegal.</li>
        </ul>
      </S>

      <S title="9. Our intellectual property">
        <p>The Service, including its design, code, logo, and the RegretFolio name, belongs to us. These Terms give you a personal, non-transferable right to use the Service, and nothing more.</p>
      </S>

      <S title="10. Ending your account">
        <p>You can delete your account at any time in Settings. We may suspend or close accounts that break these Terms or create risk for us or others. Sections that by their nature should survive, such as 6, 11, 12, and 14, survive termination.</p>
      </S>

      <S title="11. Disclaimer of warranties">
        <p className="caps">The Service is provided "as is" and "as available," without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, accuracy, and non-infringement. We do not guarantee the Service will be uninterrupted, error-free, or that price data is accurate or current.</p>
      </S>

      <S title="12. Limitation of liability">
        <p><span className="caps">To the fullest extent permitted by law, we will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for any investment or trading losses, lost profits, or lost data, arising from your use of the Service. Our total liability for any claim is limited to the greater of the amount you paid us in the 12 months before the claim or $50.</span> Some jurisdictions do not allow these limits, so they may not fully apply to you.</p>
      </S>

      <S title="13. Indemnity">
        <p>You agree to defend and hold us harmless from claims arising from Your Content, your misuse of the Service, or your violation of these Terms or the law.</p>
      </S>

      <S title="14. Governing law and disputes">
        <p>These Terms are governed by the laws of the State of Colorado, without regard to conflict-of-law rules. Before filing a claim, you agree to email <Email /> and try to resolve it informally for 30 days. Any lawsuit must be brought in the state or federal courts located in {LEGAL.county ? <><b>{LEGAL.county}</b> County, Colorado</> : 'Colorado'}, and both parties consent to that jurisdiction. Either party may bring an eligible claim in small claims court.</p>
      </S>

      <S title="15. Changes to these Terms">
        <p>We may update these Terms. For material changes, we will email you or post a notice in the app at least 14 days before they take effect. Continuing to use the Service after that means you accept the new Terms.</p>
      </S>

      <S title="16. General">
        <p>These Terms, the <Link to="/privacy">Privacy Policy</Link>, and the <Link to="/disclaimer">Disclaimer</Link> are the entire agreement between us. If any part is unenforceable, the rest stays in effect. Our failure to enforce a term is not a waiver. You may not transfer these Terms; we may transfer them as part of a merger, acquisition, or sale of assets.</p>
      </S>

      <S title="17. Contact"><ContactBlock /></S>
    </>
  );
}

function Privacy() {
  return (
    <>
      <p>RegretFolio ("RegretFolio," "we," "us") is operated by <OperatorDesc />. This policy explains what we collect, why, who we share it with, and the choices you have. The short version: we collect what we need to run the app, we never sell your data, and we never use your spending entries to target ads.</p>

      <S title="1. What we collect">
        <h3>Information you give us</h3>
        <ul>
          <li><b>Account details:</b> your email address. We don't use passwords; you sign in with a single-use email link, and we store only a secure hash of that link's token.</li>
          <li><b>Regret entries:</b> purchase amounts, dates, categories, notes, and the assets you choose to compare against. We treat this spending information as sensitive.</li>
          <li><b>Payment details:</b> if you subscribe to Pro, Stripe collects your card details directly. We never see or store your full card number. We receive a customer ID, subscription status, the last four digits and card brand, and billing country.</li>
          <li><b>Referral information:</b> your referral code, who referred you, and whether a referred friend has made a first payment, so we can award free months.</li>
          <li><b>Messages:</b> anything you send us by email or support form.</li>
        </ul>
        <h3>Information collected automatically</h3>
        <ul>
          <li><b>Usage and device data:</b> pages viewed, features used, browser type, device type, approximate location derived from IP address, and referring site.</li>
          <li><b>Referral and campaign links:</b> if you arrive through a referral or campaign link, your browser remembers which one for that visit, and we save it to your account if you sign up.</li>
          <li><b>Cookies:</b> a session cookie to keep you signed in. See section 7.</li>
        </ul>
      </S>

      <S title="2. How we use it">
        <ul>
          <li>To run the app: store your entries and calculate hypothetical values.</li>
          <li>To send emails you signed up for, including the weekly portfolio summary and newsletter, plus account and billing emails.</li>
          <li>To process subscriptions and award referral credits.</li>
          <li>To create share cards when you ask us to.</li>
          <li>To keep the service secure, prevent fraud and referral abuse, and fix bugs.</li>
          <li>To understand how the app is used, using aggregated or de-identified data, so we can improve it.</li>
          <li>To comply with law and enforce our <Link to="/terms">Terms of Service</Link>.</li>
        </ul>
        <p>We do not use your individual regret entries to target ads, and we do not share them with advertisers or brokerages.</p>
      </S>

      <S title="3. Share cards">
        <p>Share cards are images you choose to create and post. A card shows only what is on it, such as an item, an amount, an asset, and a hypothetical value, plus your referral link. Once you share a card, anyone with the link or image can see it, and we cannot pull back copies others have saved. We do not put your email or full name on cards unless you add them.</p>
        <p><b>Featured receipts.</b> If you check "Feature my receipt anonymously," you allow us to post that receipt image on RegretFolio's own social media accounts (such as Facebook, Instagram, and X) with a caption we write. Featured posts show only what is on the card. We never include your name, email, or notes, and we review every receipt before it posts. Posting sends the image and caption to those platforms, which handle it under their own policies. You can uncheck the box anytime before your receipt posts. After it posts, email us and we will delete our post, but we cannot recall copies others have saved or shared.</p>
      </S>

      <S title="4. Who we share it with">
        <p>We share personal information only with service providers who help us run RegretFolio, under contracts that limit their use of it:</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Provider</th><th>Purpose</th><th>Data involved</th></tr></thead>
            <tbody>
              <tr><td>Cloudflare</td><td>Hosting, database, security, CDN</td><td>All app data, IP addresses</td></tr>
              <tr><td>Stripe</td><td>Payments and subscriptions</td><td>Email, payment details, billing country</td></tr>
              <tr><td>Resend</td><td>Sending email</td><td>Email address, email content</td></tr>
              <tr><td>Tiingo</td><td>Historical asset prices</td><td>No personal data</td></tr>
              <tr><td>PostHog</td><td>Usage analytics (cookieless)</td><td>Usage and device data; never amounts or notes</td></tr>
            </tbody>
          </table>
        </div>
        <p>We may also disclose information to comply with a legal obligation or valid legal request, to protect the rights, safety, or property of our users or others, or as part of a merger, acquisition, or sale of assets, in which case this policy continues to apply to your data.</p>
        <p>When you click a brokerage or partner referral link, you leave RegretFolio. That partner may learn you came from us, and its own privacy policy applies.</p>
        <p><b>Support access.</b> To help fix a problem, the RegretFolio owner can view your account read-only, the same way you see it. They can't change anything while viewing, and every view is logged.</p>
        <p><b>We do not sell your personal information</b>, and we do not share it for cross-context behavioral advertising, as those terms are defined under US state privacy laws.</p>
      </S>

      <S title="5. How long we keep it">
        <ul>
          <li>Account data and entries: while your account is open. When you delete your account, we delete it within 30 days, except backups, which roll off within 30 days.</li>
          <li>Billing records: as long as tax and accounting law requires, typically 7 years.</li>
          <li>Logs and analytics: up to 12 months, then deleted or aggregated.</li>
        </ul>
      </S>

      <S title="6. Your choices and rights">
        <ul>
          <li><b>Access, correct, export, or delete:</b> you can delete entries any time, and delete your account in Settings. To request a copy of your data, email <Email />.</li>
          <li><b>Emails:</b> every marketing or weekly email has an unsubscribe link. You will still get essential account and billing emails.</li>
          <li><b>State privacy rights:</b> depending on where you live (for example, Colorado, California, Virginia, and other states with privacy laws), you may have rights to access, correct, delete, and port your data, and to opt out of sale, targeted advertising, and profiling. We honor these requests for all users regardless of state. If we deny a request, you can appeal by replying to our decision. We also honor Global Privacy Control browser signals as an opt-out.</li>
          <li>We will not discriminate against you for using any of these rights.</li>
        </ul>
        <p>We will verify your identity, usually by confirming your account email, before acting on a request, and respond within 45 days.</p>
      </S>

      <S title="7. Cookies">
        <p>We use one strictly necessary cookie to keep you signed in. Our analytics are cookieless. If we add other analytics or ads in the future, those providers may set their own cookies, and we will ask for consent where the law requires. You can block cookies in your browser, but sign-in will not work without the session cookie.</p>
      </S>

      <S title="8. Security">
        <p>We use encryption in transit (HTTPS), hashed sign-in tokens, access controls, and reputable infrastructure providers. No system is perfectly secure. If a breach affects your personal information, we will notify you as required by law.</p>
      </S>

      <S title="9. Children">
        <p>RegretFolio is for adults 18 and older. We do not knowingly collect information from anyone under 18. If you believe a minor has signed up, email <Email /> and we will delete the account.</p>
      </S>

      <S title="10. International users">
        <p>RegretFolio is run from the United States, and your data is stored and processed in the US and wherever our providers operate. If you use it from outside the US, you understand your data will be transferred to the US.</p>
      </S>

      <S title="11. Changes to this policy">
        <p>If we make material changes, we will email you or show a notice in the app at least 14 days before they take effect. The effective date at the top always shows the current version.</p>
      </S>

      <S title="12. Contact"><ContactBlock /></S>
    </>
  );
}

function DisclaimerText() {
  return (
    <>
      <p><b>Hypothetical results only.</b> RegretFolio, operated by <Operator /> ("we"), calculates what an amount of money might be worth today if it had been invested in an asset such as Bitcoin, NVIDIA, the Vanguard S&amp;P 500 ETF (VOO), a bond fund, or a savings account on a date you choose. These figures are hypothetical. You did not buy these assets, and no money was invested.</p>
      <p><b>Not investment, financial, tax, or legal advice.</b> Nothing on RegretFolio, in our emails, or on share cards is a recommendation to buy, sell, or hold any security or cryptocurrency. We are not a registered investment adviser, broker-dealer, or financial planner. Talk to a qualified professional before making financial decisions.</p>
      <p><b>Simplified calculations.</b> Our numbers ignore trading fees, spreads, taxes, inflation, and the practical difficulty of buying at a given moment. Stock values use closing prices adjusted for splits and dividends; crypto values use daily closing prices. The high-yield savings option assumes a fixed 4% APY compounded daily, while real savings rates have changed over time. Cryptocurrency prices vary between exchanges. Real results would differ, sometimes a lot.</p>
      <p><b>Past performance does not predict future results.</b> Assets that went up in the past can go down, including to zero. Cryptocurrencies are especially volatile.</p>
      <p><b>Data accuracy.</b> Prices come from third-party sources (Tiingo) and may be delayed, incomplete, or wrong. We do not guarantee accuracy and are not liable for decisions made based on our numbers.</p>
      <p><b>Referral and affiliate links.</b> We may earn a commission from brokerages or other partners when you sign up through our links. We are not affiliated with, endorsed by, or sponsored by any company whose asset appears on RegretFolio. Company names and tickers are used only to identify those assets.</p>
      <p><b>Entertainment purpose.</b> RegretFolio is meant to help you reflect on spending habits in a lighthearted way. It is not a budgeting, accounting, or financial planning service.</p>
      <p>Questions: <Email /></p>
    </>
  );
}
