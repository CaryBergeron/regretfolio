-- When a free user asked to be told about Pro (NULL = not on the waitlist).
ALTER TABLE users ADD COLUMN pro_waitlist_at TEXT;
