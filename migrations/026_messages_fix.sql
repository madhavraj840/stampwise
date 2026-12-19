-- 024 was edited after it had already run on production, so these three lines never reached it. Safe to run again anywhere.
ALTER TABLE shop_messages DROP CONSTRAINT IF EXISTS shop_messages_audience_check;
ALTER TABLE shop_messages ADD CONSTRAINT shop_messages_audience_check CHECK (audience IN ('all','active','lapsed','ready','close','new','away','reg','pick'));
ALTER TABLE shop_messages ADD COLUMN IF NOT EXISTS ids int[];
ALTER TABLE shops ADD COLUMN IF NOT EXISTS msg_templates jsonb;
