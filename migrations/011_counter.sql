-- Counter: stamps given by the shop (phone number / customer QR), undo, bonus stamps (welcome, birthday),
-- anti-fraud limits as a shop setting, stamp expiry, notes on a customer.

-- how each stamp was given. scan = the customer scanned the shop QR (asks the shop); the others are given by the shop
ALTER TABLE stamp_requests ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'scan';
DO $$ BEGIN
  ALTER TABLE stamp_requests ADD CONSTRAINT stamp_requests_source CHECK (source IN ('scan','qr','phone','welcome','birthday'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE stamp_requests ADD COLUMN IF NOT EXISTS n int NOT NULL DEFAULT 1 CHECK (n BETWEEN 1 AND 5); -- stamps given (bonus stamps can be several)
ALTER TABLE stamp_requests ADD COLUMN IF NOT EXISTS cycle int;          -- which card (cycle) the stamps went on: undo only works on the same card
ALTER TABLE stamp_requests ADD COLUMN IF NOT EXISTS undo_reason text;
ALTER TABLE stamp_requests DROP CONSTRAINT IF EXISTS stamp_requests_status_check;
ALTER TABLE stamp_requests ADD CONSTRAINT stamp_requests_status_check CHECK (status IN ('pending','approved','declined','undone'));
-- one waiting request per customer applies to customer scans only; shop stamps are decided at once
DROP INDEX IF EXISTS one_pending;
CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON stamp_requests(customer_id, shop_id) WHERE status='pending' AND source='scan';

-- the stamp that earned a reward: undoing the stamp voids the reward (if it was not given yet)
ALTER TABLE claims ADD COLUMN IF NOT EXISTS request_id int;
ALTER TABLE claims DROP CONSTRAINT IF EXISTS claims_status_check;
ALTER TABLE claims ADD CONSTRAINT claims_status_check CHECK (status IN ('earned','redeemed','void'));

ALTER TABLE shops ADD COLUMN IF NOT EXISTS fraud_limits boolean NOT NULL DEFAULT true;  -- 2 an hour, 20 a day, 10 min wait after a decline
ALTER TABLE shops ADD COLUMN IF NOT EXISTS stamp_expiry_months int CHECK (stamp_expiry_months IN (1,2,3,6)); -- null = stamps never expire
ALTER TABLE shops ADD COLUMN IF NOT EXISTS welcome_stamps int NOT NULL DEFAULT 0 CHECK (welcome_stamps BETWEEN 0 AND 5);
ALTER TABLE shops ADD COLUMN IF NOT EXISTS birthday_stamps int NOT NULL DEFAULT 0 CHECK (birthday_stamps BETWEEN 0 AND 5);

ALTER TABLE cards ADD COLUMN IF NOT EXISTS note text;      -- the shop's private note about this customer
ALTER TABLE cards ADD COLUMN IF NOT EXISTS bday_year int;  -- year the birthday stamps were last given
