-- messages: send later (status 'scheduled' until send_at), and automatic messages (welcome, win back, close to a reward,
-- unused reward, birthday). auto_msgs = {rule:{on:bool,b:text}}; auto_at = last automatic run, so it runs at most every 10 min
ALTER TABLE shop_messages ADD COLUMN IF NOT EXISTS send_at timestamptz;
ALTER TABLE shop_messages ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','scheduled','cancelled'));
CREATE INDEX IF NOT EXISTS shop_messages_due ON shop_messages(send_at) WHERE status='scheduled';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS auto_msgs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS auto_at timestamptz;
-- one row per automatic message sent: k makes each occasion unique (the cycle, the claim, the year...)
CREATE TABLE IF NOT EXISTS auto_sent(
  shop_id int NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id int NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  rule text NOT NULL, k text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(shop_id,customer_id,rule,k));
CREATE INDEX IF NOT EXISTS auto_sent_recent ON auto_sent(shop_id,customer_id,created_at);
ALTER TABLE shop_messages DROP CONSTRAINT IF EXISTS shop_messages_audience_check;
ALTER TABLE shop_messages ADD CONSTRAINT shop_messages_audience_check CHECK (audience IN ('all','active','lapsed','ready','close','new','away','reg','pick'));
-- "Choose people": the customers picked for one message
ALTER TABLE shop_messages ADD COLUMN IF NOT EXISTS ids int[];
-- the shop's own message ideas (the chips above the message box): [{name,text}], null = the built-in ones
ALTER TABLE shops ADD COLUMN IF NOT EXISTS msg_templates jsonb;
