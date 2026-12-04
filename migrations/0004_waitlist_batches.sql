-- Which Resend batch segment a waitlisted user was put in, so batches never overlap.
ALTER TABLE users ADD COLUMN waitlist_batch TEXT;
ALTER TABLE users ADD COLUMN waitlist_batch_at TEXT;
