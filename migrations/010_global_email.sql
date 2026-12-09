-- Going global: customers join with an email, a phone number from any country, or both.
-- Phone numbers are stored as +<country code><number> (existing Indian numbers get +91).
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_phone_fmt;
UPDATE customers SET phone='+91'||phone WHERE phone ~ '^[6-9][0-9]{9}$';
ALTER TABLE customers ADD CONSTRAINT customers_phone_fmt CHECK (phone ~ '^\+[1-9][0-9]{6,14}$');
ALTER TABLE customers ADD COLUMN IF NOT EXISTS email text;              -- lower case; one account per email
CREATE UNIQUE INDEX IF NOT EXISTS customers_email ON customers(email);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS birthday date;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS marketing_ok boolean NOT NULL DEFAULT false; -- agreed to offers from shops
ALTER TABLE customers ADD COLUMN IF NOT EXISTS terms_at timestamptz;    -- when they accepted the terms
DO $$ BEGIN
  ALTER TABLE customers ADD CONSTRAINT customers_contact CHECK (status='deleted' OR phone IS NOT NULL OR email IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- each shop's country (default phone prefix), currency and clock ("today", daily stats)
ALTER TABLE shops ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'IN';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'INR';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata';
-- shops must confirm their email before they can log in. Shops that signed up before this are trusted.
ALTER TABLE shops ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
UPDATE shops SET email_verified_at=created_at WHERE email_verified_at IS NULL;

-- one-time codes and links sent by email. Only a hash is stored; the id is the "ticket" the browser holds.
CREATE TABLE IF NOT EXISTS email_codes(
  id text PRIMARY KEY,
  purpose text NOT NULL CHECK (purpose IN ('shop_verify','shop_reset','shop_email','customer_login','customer_email')),
  subject_id int NOT NULL,            -- shops.id or customers.id
  email text,                         -- the new address, for "change email"
  code_hash text NOT NULL, tries int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS email_codes_exp ON email_codes(expires_at);
