export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL: string;
  EMAIL_FROM: string;
  TIINGO_API_KEY?: string;
  RESEND_API_KEY?: string;
  DEV_MODE?: string;
  POSTHOG_KEY?: string;
  POSTHOG_HOST?: string;
  ADMIN_EMAILS?: string;
  ADMIN_EMAIL_SHA256?: string;
  // Social auto-posting (all optional; each platform stays off until its secrets are set).
  META_GRAPH_VERSION?: string;
  META_PAGE_ID?: string;
  META_PAGE_TOKEN?: string;
  META_IG_USER_ID?: string;
  X_API_KEY?: string;
  X_API_SECRET?: string;
  X_ACCESS_TOKEN?: string;
  X_ACCESS_SECRET?: string;
};

export const isDev = (env: Env) => env.DEV_MODE === 'true';
