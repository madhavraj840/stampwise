-- 016: plans (Starter / Growth / Premium), the Growth trial, manual payments, prices per country group, undo on card actions.
-- What a shop gets right now = the best of: its paid plan (while paid_until is ahead), Growth during the trial, free Starter.
-- Billing is off: nobody is ever cut off; after the trial a shop simply drops to Starter.
UPDATE shops SET plan='starter' WHERE plan NOT IN ('starter','growth','premium');
ALTER TABLE shops ALTER COLUMN plan SET DEFAULT 'starter';
ALTER TABLE shops ADD CONSTRAINT shops_plan_check CHECK (plan IN ('starter','growth','premium'));
-- existing shops get the 7-day Growth trial from the day this runs
ALTER TABLE shops ADD COLUMN IF NOT EXISTS trial_ends timestamptz NOT NULL DEFAULT now()+interval '7 days';
ALTER TABLE shops ADD COLUMN IF NOT EXISTS paid_until timestamptz;

-- monthly price per plan and country group, in whole units of the currency. Changed from the admin panel, for every shop at once.
-- These first numbers are placeholders until the prices are decided
CREATE TABLE IF NOT EXISTS plan_prices(id serial UNIQUE,
  grp text NOT NULL, plan text NOT NULL CHECK (plan IN ('starter','growth','premium')),
  currency text NOT NULL, monthly int NOT NULL CHECK (monthly>=0), PRIMARY KEY(grp,plan));
INSERT INTO plan_prices(grp,plan,currency,monthly) VALUES ('IN','starter','INR',499),('IN','growth','INR',999),('IN','premium','INR',1999),
  ('INTL','starter','USD',19),('INTL','growth','USD',35),('INTL','premium','USD',59) ON CONFLICT DO NOTHING;

-- undo the last card action (points, top-up, pack, membership...): what the membership end date was before, and when it was undone
ALTER TABLE card_tx ADD COLUMN IF NOT EXISTS prev_until date;
ALTER TABLE card_tx ADD COLUMN IF NOT EXISTS undone_at timestamptz;
