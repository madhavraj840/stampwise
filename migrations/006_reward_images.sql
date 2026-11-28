-- Optional picture per reward, shown to customers. Same design as shop logos: shrunk in the shop's browser,
-- stored small, served with a versioned immutable URL (img_ver 0 = no picture, bumps on every upload).
ALTER TABLE rewards ADD COLUMN IF NOT EXISTS img_ver int NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS reward_images(reward_id int PRIMARY KEY REFERENCES rewards ON DELETE CASCADE, type text NOT NULL, img bytea NOT NULL);
