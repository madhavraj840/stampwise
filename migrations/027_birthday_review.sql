-- Birthday: when it was set (a birthday gift needs it on the card for 30 days), the last change (shown to the shop,
-- customers can change it once a year) and who set it (the customer, or the shop at the counter).
ALTER TABLE customers ADD COLUMN IF NOT EXISTS birthday_set_at timestamptz;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS birthday_prev date;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS birthday_changed_at timestamptz;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS birthday_by text CHECK (birthday_by IN ('customer','shop'));
UPDATE customers SET birthday_set_at=created_at WHERE birthday IS NOT NULL AND birthday_set_at IS NULL;

-- Birthday gift the shop picks: bonus stamps (birthday_stamps), one of its rewards, its own gift text, or none.
ALTER TABLE shops ADD COLUMN IF NOT EXISTS bday_kind text NOT NULL DEFAULT 'none' CHECK (bday_kind IN ('none','stamps','reward','own'));
ALTER TABLE shops ADD COLUMN IF NOT EXISTS bday_reward int REFERENCES rewards ON DELETE SET NULL;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS bday_text text CHECK (length(bday_text)<=60);
UPDATE shops SET bday_kind='stamps' WHERE birthday_stamps>0 AND bday_kind='none';
-- a birthday gift waits 14 days, then the daily job voids it. Normal rewards never expire (expires_at stays null)
ALTER TABLE claims ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS kind text;  -- 'birthday' for birthday gifts, null for card rewards

-- Google review prompt, per card: last "Review on Google" tap (no prompt for 14 days), last "Not now" (7 days),
-- and "I have already reviewed" (no prompt again on this card cycle; a new card or rejoining clears it)
ALTER TABLE cards ADD COLUMN IF NOT EXISTS review_at timestamptz;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS review_skip_at timestamptz;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS reviewed_cycle int;
