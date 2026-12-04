-- Recurring regrets (subscriptions): repeat = 'monthly' means the amount is
-- paid again every month from spent_on until ends_on (NULL = still paying).
ALTER TABLE regrets ADD COLUMN repeat TEXT;
ALTER TABLE regrets ADD COLUMN ends_on TEXT;
