-- clickwrap evidence: which version of the Terms + Data Processing Agreement each shop accepted, when, from where.
-- No foreign key on purpose: the record must outlive a deleted shop (kept 8 years after closing, see /privacy)
CREATE TABLE IF NOT EXISTS shop_agreements(
  id bigserial PRIMARY KEY,
  shop_id int NOT NULL,
  shop_name text NOT NULL, shop_email text NOT NULL,  -- snapshot: who agreed, even after the shop is renamed or deleted
  version text NOT NULL,                             -- legal.json version (Terms + DPA together)
  method text NOT NULL CHECK (method IN ('signup','prompt')),
  ip text, user_agent text,
  accepted_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS shop_agreements_shop ON shop_agreements(shop_id);
ALTER TABLE shops ADD COLUMN IF NOT EXISTS agreed_ver text;  -- latest version this shop accepted; null = never (shops from before clickwrap)
