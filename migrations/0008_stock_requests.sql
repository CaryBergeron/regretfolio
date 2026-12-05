-- Stocks/coins people asked us to add (free and Pro).
CREATE TABLE stock_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX stock_requests_symbol ON stock_requests(symbol);
