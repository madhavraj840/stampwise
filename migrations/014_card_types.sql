-- Seven card types. Every existing shop stays a stamp card ('stamp' default), so nothing changes for them.
-- card_cfg holds the few numbers each type needs (points per amount, top-up bonus, pack size, membership months, coupon offer).
ALTER TABLE shops ADD COLUMN IF NOT EXISTS card_type text NOT NULL DEFAULT 'stamp'
  CHECK (card_type IN ('stamp','points','levels','prepaid','membership','pack','coupon'));
ALTER TABLE shops ADD COLUMN IF NOT EXISTS card_cfg jsonb NOT NULL DEFAULT '{}';
-- one number per card: points, prepaid money (whole units), pack visits left, or coupon uses. Never negative
ALTER TABLE cards ADD COLUMN IF NOT EXISTS balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0);
ALTER TABLE cards ADD COLUMN IF NOT EXISTS valid_until date; -- membership end date
-- every change to a balance or membership, so a shop can see what happened and when
CREATE TABLE IF NOT EXISTS card_tx(
  id serial PRIMARY KEY,
  shop_id int NOT NULL REFERENCES shops ON DELETE CASCADE,
  customer_id int REFERENCES customers ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('earn','redeem','topup','charge','start','checkin','sell','use')),
  amount bigint NOT NULL DEFAULT 0, balance bigint, bill int, note text,
  staff_id int REFERENCES shop_staff ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS card_tx_cust ON card_tx(shop_id, customer_id, id);
