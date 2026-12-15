-- Paddle billing: the shop's subscription and Paddle customer. plan + paid_until stay the source of truth for what a shop gets
ALTER TABLE shops ADD COLUMN IF NOT EXISTS paddle_sub text UNIQUE;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS paddle_customer text;
-- prices: one EUR list for every country (25/45/75 before tax), shown and charged in the visitor's currency where Paddle supports it
UPDATE plan_prices SET currency='EUR',monthly=CASE plan WHEN 'starter' THEN 25 WHEN 'growth' THEN 45 ELSE 75 END WHERE grp='INTL';
