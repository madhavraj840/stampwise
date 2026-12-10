-- Staff logins (counter only). shop_staff and stamp_requests.decided_by exist since 003.
-- who gave a reward (null = the owner), next to decided_by on stamps
ALTER TABLE claims ADD COLUMN IF NOT EXISTS redeemed_by int REFERENCES shop_staff ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS staff_shop ON shop_staff(shop_id);
CREATE INDEX IF NOT EXISTS req_by ON stamp_requests(decided_by) WHERE decided_by IS NOT NULL;
