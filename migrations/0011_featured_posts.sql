-- Featured receipts: cards users opted in to have posted (anonymously) on RegretFolio's
-- own Facebook, Instagram and X accounts. Nothing posts until the owner approves it in /admin.
-- status: pending (waiting for review) | approved (queued) | posting | posted | failed | rejected
CREATE TABLE featured_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  share_id TEXT NOT NULL UNIQUE REFERENCES shares(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  card_jpg BLOB NOT NULL,              -- Instagram only accepts JPEG
  spent_cents INTEGER NOT NULL,
  worth_cents INTEGER NOT NULL,
  top_category TEXT,
  best_asset TEXT,
  regret_count INTEGER NOT NULL DEFAULT 0,
  caption TEXT NOT NULL,
  tags_x TEXT NOT NULL DEFAULT '',
  tags_facebook TEXT NOT NULL DEFAULT '',
  tags_instagram TEXT NOT NULL DEFAULT '',
  results TEXT,                        -- JSON per platform: { ok, id?, error?, at }
  reviewed_at TEXT,
  posted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX featured_posts_status ON featured_posts(status, reviewed_at);
CREATE INDEX featured_posts_user ON featured_posts(user_id);

-- Owner settings for the posting schedule (key/value).
CREATE TABLE social_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
