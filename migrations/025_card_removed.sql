-- a shop can remove its card (customers' cards end, stamping stops) and add a new one later. Set = no card right now
ALTER TABLE shops ADD COLUMN IF NOT EXISTS card_removed_at timestamptz;
