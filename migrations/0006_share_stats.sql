-- Share analytics for the admin page (no amounts or personal data).
-- share_taps: a user tapped a share button (channel), completed=1 when the phone's
--   share sheet reported the share went through.
-- share_views: someone opened a /r/<id> link (kind 'visit') or a link-preview bot
--   fetched it (kind 'preview'), which happens when the link is pasted into a post or chat.
CREATE TABLE share_taps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  share_id TEXT,
  channel TEXT NOT NULL,
  completed INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX share_taps_created ON share_taps(created_at);
CREATE TABLE share_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  share_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  agent TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX share_views_created ON share_views(created_at);
