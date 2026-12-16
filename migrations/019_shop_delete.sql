-- shops can delete their own account, confirmed by a code sent to the login email
ALTER TABLE email_codes DROP CONSTRAINT IF EXISTS email_codes_purpose_check;
ALTER TABLE email_codes ADD CONSTRAINT email_codes_purpose_check
  CHECK (purpose IN ('shop_verify','shop_reset','shop_email','shop_delete','customer_login','customer_email'));
