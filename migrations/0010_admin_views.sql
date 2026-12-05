-- Audit log of the owner viewing a user's account read-only ("View as").
CREATE TABLE admin_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  started_at TEXT NOT NULL DEFAULT (datetime('now'))
);
