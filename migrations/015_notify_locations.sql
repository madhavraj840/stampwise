-- Customer notifications: a customer's phone subscriptions (web push), and the messages shops send.
-- Only customers who allowed notifications AND agreed to offers (customers.marketing_ok) receive shop messages.
CREATE TABLE IF NOT EXISTS customer_push(
  endpoint text PRIMARY KEY, customer_id int NOT NULL REFERENCES customers ON DELETE CASCADE,
  p256dh text NOT NULL, auth text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS customer_push_c ON customer_push(customer_id);
CREATE TABLE IF NOT EXISTS shop_messages(
  id serial PRIMARY KEY, shop_id int NOT NULL REFERENCES shops ON DELETE CASCADE,
  title text NOT NULL, body text NOT NULL,
  audience text NOT NULL CHECK (audience IN ('all','active','lapsed','ready')),
  reached int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS shop_messages_s ON shop_messages(shop_id, created_at);
-- the shop's spot on the map (picked on a map in Settings); null = not set
ALTER TABLE shops ADD COLUMN IF NOT EXISTS lat double precision CHECK (lat BETWEEN -90 AND 90);
ALTER TABLE shops ADD COLUMN IF NOT EXISTS lng double precision CHECK (lng BETWEEN -180 AND 180);
