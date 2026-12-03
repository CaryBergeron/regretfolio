-- RegretFolio initial schema. Money is stored in integer cents.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  usual_mix TEXT NOT NULL DEFAULT '[{"asset":"BTC","pct":50},{"asset":"NVDA","pct":50}]',
  theme TEXT NOT NULL DEFAULT 'system',
  -- Ready for later: subscriptions and referrals.
  plan TEXT NOT NULL DEFAULT 'free',
  pro_until TEXT,
  stripe_customer_id TEXT,
  referral_code TEXT UNIQUE,
  referred_by TEXT REFERENCES users(id),
  -- First-touch attribution captured at signup (no personal data).
  signup_ref_code TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT
);

CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  attribution TEXT,                 -- JSON of first-touch utm_* / ref_code
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE regrets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  spent_on TEXT NOT NULL,           -- YYYY-MM-DD
  category TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX regrets_user_date ON regrets(user_id, spent_on);

-- How each regret is split across assets, with the hypothetical units bought.
CREATE TABLE allocations (
  regret_id TEXT NOT NULL REFERENCES regrets(id) ON DELETE CASCADE,
  asset TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  price_date TEXT NOT NULL,         -- trading day whose close was used
  price REAL NOT NULL,
  units REAL NOT NULL,
  PRIMARY KEY (regret_id, asset)
);

-- Daily closing prices cache, filled from the price provider.
CREATE TABLE prices (
  asset TEXT NOT NULL,
  day TEXT NOT NULL,                -- YYYY-MM-DD
  close REAL NOT NULL,
  PRIMARY KEY (asset, day)
);

-- Tracks which date ranges have been fetched so we don't refetch gaps (weekends, holidays).
CREATE TABLE price_coverage (
  asset TEXT PRIMARY KEY,
  from_day TEXT NOT NULL,
  to_day TEXT NOT NULL
);
