-- Public share links for regret receipts. Each share stores the card image (portrait,
-- for downloads) and a 1200x630 link-preview image that Facebook/X/iMessage show.
CREATE TABLE shares (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  worth_cents INTEGER NOT NULL DEFAULT 0,
  card_png BLOB NOT NULL,
  og_png BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX shares_user ON shares(user_id, created_at);
