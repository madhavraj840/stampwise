-- A level's name is its badge (Gold, Diamond...): the typed name is gone
ALTER TABLE reward_tiers DROP COLUMN IF EXISTS name;
