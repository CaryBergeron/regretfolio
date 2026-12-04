# One-time Cloudflare setup

You do these steps yourself in the Cloudflare and Resend dashboards. Never paste keys into chat or commit them to GitHub.

## 1. Create the database

Cloudflare dashboard › **Storage & Databases › D1** › **Create database**. Name it `regretfolio`.
Copy its **Database ID** and replace `REPLACE_WITH_YOUR_D1_DATABASE_ID` in `wrangler.jsonc` (the ID is not a secret).

## 2. Connect the GitHub repo (auto-deploy on every push)

Cloudflare dashboard › **Workers & Pages › Create › Import a repository** › pick `CaryBergeron/regretfolio`.

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler d1 migrations apply regretfolio --remote && npx wrangler deploy`

Every push to `main` then builds, applies any new database migrations and goes live. Other branches get preview links.

## 3. Add the secrets

In the Worker › **Settings › Variables and Secrets**, add these as **Secret** (encrypted):

| Name | Where to get it |
| --- | --- |
| `TIINGO_API_KEY` | tiingo.com › Account › API › Token |
| `RESEND_API_KEY` | resend.com › API Keys › Create (sending access only) |

## 4. Verify your domain in Resend

resend.com › **Domains › Add domain** › `regretfolio.com`. Resend shows DNS records; add them in Cloudflare › regretfolio.com › **DNS**. Sign-in emails come from `login@regretfolio.com` (change `EMAIL_FROM` in `wrangler.jsonc` if you prefer another address).

## 5. Point regretfolio.com at the app

Worker › **Settings › Domains & Routes › Add › Custom domain** › `regretfolio.com` (and `www.regretfolio.com` if you want).

## 6. Optional: analytics

- **Traffic:** Cloudflare › regretfolio.com › **Web Analytics** › enable (no code needed).
- **Product events:** create a PostHog project (US cloud), then put its public project key (starts with `phc_`) in `POSTHOG_KEY` in `wrangler.jsonc`.
- **Admin page:** add a Text variable `ADMIN_EMAILS` with your email (comma-separate several). Then open regretfolio.com/admin, or Settings › Admin dashboard.

## 7. Try it

Open https://regretfolio.com, enter your email, tap the link, and log your first regret. Prices refresh daily at 22:30 UTC, after US markets close.

## If pushes stop deploying

If the Worker's Settings › Build page shows "This project is disconnected from your Git account", click Manage and grant the Cloudflare app access to the repository again, or Disconnect and reconnect it. The build settings are: build command `npm run build`; deploy command `npx wrangler d1 migrations apply regretfolio --remote && npx wrangler deploy`.
