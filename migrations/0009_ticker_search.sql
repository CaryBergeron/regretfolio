-- Cached Tiingo ticker searches (shared across users) and the resolved
-- company/coin name on stock requests.
CREATE TABLE ticker_search_cache (
  q TEXT PRIMARY KEY,
  results TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
ALTER TABLE stock_requests ADD COLUMN name TEXT;
ALTER TABLE stock_requests ADD COLUMN kind TEXT;
