# RegretFolio

Log the purchases you regret and see what that money would be worth if you had invested it instead.

**Hypothetical returns only. Not investment advice.**

## Stack

- **Frontend:** React + Vite, installable as a phone app (PWA). Light, dark and system themes.
- **Backend:** a Cloudflare Worker using [Hono](https://hono.dev), serving the API under `/api` and the built frontend.
- **Database:** Cloudflare D1 (SQLite). Schema in `migrations/`.
- **Prices:** Tiingo daily closes (stocks/ETFs and crypto), cached in D1 and refreshed daily by a cron trigger. The provider sits behind one interface in `src/worker/prices.ts`, so it can be swapped.
- **Sign-in:** passwordless email links sent with Resend.
- **Analytics:** allowlisted events forwarded server-side to PostHog (no cookies, no amounts or notes). Off until `POSTHOG_KEY` is set.

## Features (free core)

- Email sign-in, no passwords
- Quick log in under 10 seconds: amount, category, done (uses your usual mix)
- More options: note, backdating (uses that day's close), split across up to six assets, save as usual mix
- Dashboard: total worth vs. spent, shaded "regret gap" chart (1W to ALL), shadow portfolio by asset, recent regrets, regret-free streak
- All regrets list with delete
- Settings: theme, usual mix, sign out, delete account
- "Hypothetical, not investment advice" in the footer of every page, beside the dashboard chart and on the log preview

Assets: Bitcoin, Ethereum, NVIDIA, Tesla, Apple, S&P 500 (VOO).

The database already has columns for plans, Stripe customers and referral codes, so Pro, share cards and referrals can be added without a rewrite.

## Local development

```sh
npm install
cp .dev.vars.example .dev.vars        # leave keys empty for fake prices + login links in the console
npm run db:migrate:local
npm run build && npx wrangler dev      # http://localhost:8787
```

For hot reload of the frontend, run `npx wrangler dev` in one terminal and `npm run dev` in another (Vite proxies `/api` to the worker).

With no `RESEND_API_KEY` in dev mode, the sign-in page shows a "Dev mode: open sign-in link" button instead of sending an email.

## Deploying to Cloudflare

See [SETUP.md](SETUP.md) for the one-time setup (database, secrets, GitHub connection, domain).
