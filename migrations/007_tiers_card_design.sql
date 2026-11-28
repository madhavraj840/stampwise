-- Spend levels: a customer's level = the highest tier whose amount their TOTAL spend at the shop has reached.
-- The lowest level has no row and no name. Changing a tier's amount applies at once (levels are worked out on every read).
CREATE TABLE IF NOT EXISTS reward_tiers(
  id serial PRIMARY KEY, shop_id int NOT NULL REFERENCES shops ON DELETE CASCADE,
  name text NOT NULL, min_spend int NOT NULL CHECK (min_spend >= 1),
  badge text NOT NULL DEFAULT 'gold', created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(shop_id, min_spend));
-- null = everyone; otherwise customers at this tier and above
ALTER TABLE rewards ADD COLUMN IF NOT EXISTS tier_id int REFERENCES reward_tiers ON DELETE SET NULL;
-- bill amounts the shop logs (whole rupees). Never sent to customers
ALTER TABLE cards ADD COLUMN IF NOT EXISTS spend bigint NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS purchases(
  id serial PRIMARY KEY, shop_id int NOT NULL REFERENCES shops ON DELETE CASCADE,
  customer_id int REFERENCES customers ON DELETE SET NULL, amount int NOT NULL CHECK (amount > 0),
  request_id int, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS purchases_cust ON purchases(shop_id, customer_id, id);
ALTER TABLE shop_days ADD COLUMN IF NOT EXISTS sales bigint NOT NULL DEFAULT 0;

-- card look: header colour, header and background pictures (stored like logos, versioned URLs)
ALTER TABLE shops ADD COLUMN IF NOT EXISTS card_head_color text CHECK (card_head_color ~ '^#[0-9a-f]{6}$');
ALTER TABLE shops ADD COLUMN IF NOT EXISTS card_head_ver int NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS card_body_ver int NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS shop_card_images(
  shop_id int NOT NULL REFERENCES shops ON DELETE CASCADE, kind text NOT NULL CHECK (kind IN ('head','body')),
  type text NOT NULL, img bytea NOT NULL, PRIMARY KEY(shop_id, kind));

-- WhatsApp message templates the shop edits; null = the built-in ones
ALTER TABLE shops ADD COLUMN IF NOT EXISTS wa_templates jsonb;
