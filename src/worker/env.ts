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
};

export const isDev = (env: Env) => env.DEV_MODE === 'true';
