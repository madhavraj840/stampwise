-- Rewards never expire. Rewards that had already expired unused could not be used: they are removed first,
-- so no old reward comes back to life when the expiry date goes away.
DELETE FROM claims WHERE status='earned' AND expires_at<=now();
ALTER TABLE claims DROP COLUMN IF EXISTS expires_at;
ALTER TABLE rewards DROP COLUMN IF EXISTS expiry_days;
