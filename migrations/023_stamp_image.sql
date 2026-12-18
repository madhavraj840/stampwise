-- a shop's own stamp picture (instead of the built-in stamp designs), stored like the card background
ALTER TABLE shops ADD COLUMN IF NOT EXISTS stamp_img_ver int NOT NULL DEFAULT 0;
ALTER TABLE shop_card_images DROP CONSTRAINT IF EXISTS shop_card_images_kind_check;
ALTER TABLE shop_card_images ADD CONSTRAINT shop_card_images_kind_check CHECK (kind IN ('head','body','stamp'));
