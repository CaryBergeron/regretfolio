-- Milestone alerts (Pro): email the user once when a regret, or all regrets
-- together (regret_id NULL), is worth at least threshold_cents.
CREATE TABLE alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  regret_id TEXT REFERENCES regrets(id) ON DELETE CASCADE,
  threshold_cents INTEGER NOT NULL,
  fired_at TEXT,
  fired_worth_cents INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX alerts_user ON alerts(user_id);
CREATE INDEX alerts_open ON alerts(fired_at);
