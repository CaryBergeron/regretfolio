-- When the owner comped a user to Pro (no Stripe subscription).
ALTER TABLE users ADD COLUMN comped_at TEXT;
