-- Referrals: a customer shares their link; when the friend's first stamp is approved, the customer gets bonus stamps.
ALTER TABLE shops ADD COLUMN IF NOT EXISTS referral_stamps int NOT NULL DEFAULT 0 CHECK (referral_stamps BETWEEN 0 AND 5); -- 0 = off
ALTER TABLE shops ADD COLUMN IF NOT EXISTS referral_max int NOT NULL DEFAULT 20 CHECK (referral_max BETWEEN 1 AND 100);    -- friends per customer

ALTER TABLE stamp_requests DROP CONSTRAINT IF EXISTS stamp_requests_source;
ALTER TABLE stamp_requests ADD CONSTRAINT stamp_requests_source CHECK (source IN ('scan','qr','phone','welcome','birthday','referral'));

-- one row per friend per shop: a friend is only ever brought by one customer
CREATE TABLE IF NOT EXISTS referrals(
  shop_id int NOT NULL REFERENCES shops ON DELETE CASCADE,
  friend_id int NOT NULL REFERENCES customers ON DELETE CASCADE,
  referrer_id int NOT NULL REFERENCES customers ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  rewarded_at timestamptz,                    -- set when the friend's first stamp is approved and the bonus is given
  PRIMARY KEY(shop_id,friend_id));
CREATE INDEX IF NOT EXISTS referrals_by ON referrals(shop_id,referrer_id);
