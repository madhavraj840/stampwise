-- Stamp ink colour picked by the shop. NULL = the default stamp blue, so existing shops look exactly as before.
ALTER TABLE shops ADD COLUMN IF NOT EXISTS stamp_color text CHECK (stamp_color ~ '^#[0-9a-f]{6}$');
