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

## 8. Optional: social auto-posting (featured receipts)

Users can check **Feature my receipt anonymously** under their share buttons. Those receipts land in **/admin › Social auto-posting**. Nothing posts until you approve it, and nothing posts on a schedule until you switch **Schedule on** there. Each platform stays "not connected" until its secrets are set, so you can connect them one at a time.

### Facebook Page + Instagram (Meta)

1. Have a RegretFolio **Facebook Page**, and switch the RegretFolio **Instagram** account to a **Professional › Business** account linked to that Page (Instagram › Settings › Account type and tools, then link the Page in Meta Business Suite › Settings › Accounts › Instagram).
2. developers.facebook.com › **My Apps › Create app** › type **Business**, connected to your Business portfolio. Add the **Instagram** and **Facebook Login for Business** products.
3. App settings › Basic: set the Privacy Policy URL to `https://regretfolio.com/privacy`, add an icon, then switch the app to **Live**. You only post to Pages and accounts you own, so standard access should be enough. If Meta asks for App Review, stop and ask Claude.
4. Tools › **Graph API Explorer**: pick the app, **Get User Access Token** with `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management`.
5. Tools › **Access Token Debugger** › paste that token › **Extend Access Token** (long-lived).
6. Back in the Explorer with the long-lived token: `GET me/accounts`. Copy your Page's `id` and `access_token` (a Page token made from a long-lived user token doesn't expire).
7. `GET <page id>?fields=instagram_business_account` and copy the Instagram `id`.
8. Add Cloudflare **Secrets**: `META_PAGE_ID`, `META_PAGE_TOKEN`, `META_IG_USER_ID`. (Optional Text variable `META_GRAPH_VERSION`, default `v24.0`.)

### X

1. Sign in to developer.x.com as **@regretfolio**, create a Project and App, and buy a small amount of credits. X charges per post (about $0.015 for a post without a link, $0.20 with one, so featured posts on X carry no link; the card shows regretfolio.com).
2. App › **User authentication settings** › App permissions **Read and write**, type **Web App, Automated App or Bot**, callback and website `https://regretfolio.com`.
3. App › **Keys and tokens**: copy the API Key and Secret, then **generate** the Access Token and Secret (do it *after* step 2 so they carry write access).
4. Add Cloudflare **Secrets**: `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`.

### Go live

Open /admin › Social auto-posting. Each connected platform shows **connected**. Approve one receipt, press **Post now** to check it on all three, then pick posting hours (Denver time, default 11 AM and 6 PM) and switch **Schedule on**. The Worker checks every hour and posts the oldest approved receipt at each chosen hour. A failed platform shows its error on the item; press **Retry failed** to resend only the ones that failed.

## If pushes stop deploying

If the Worker's Settings › Build page shows "This project is disconnected from your Git account", click Manage and grant the Cloudflare app access to the repository again, or Disconnect and reconnect it. The build settings are: build command `npm run build`; deploy command `npx wrangler d1 migrations apply regretfolio --remote && npx wrangler deploy`.
