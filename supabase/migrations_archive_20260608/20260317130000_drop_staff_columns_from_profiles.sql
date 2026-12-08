-- Phase 3: Drop staff-only columns from profiles (run AFTER code is deployed)
-- Verify all 15 staff users have staff_profiles rows before running:
--   SELECT count(*) FROM staff_profiles; -- should match staff count
--   SELECT p.id, p.full_name FROM profiles p
--     JOIN user_roles ur ON ur.user_id = p.id
--     WHERE ur.role IN ('admin','director','manager','consultant','cs','commercial','marketing','financial')
--     AND NOT EXISTS (SELECT 1 FROM staff_profiles sp WHERE sp.id = p.id);
--   -- should return 0 rows

ALTER TABLE profiles DROP COLUMN IF EXISTS bio;
ALTER TABLE profiles DROP COLUMN IF EXISTS specialties;
ALTER TABLE profiles DROP COLUMN IF EXISTS google_calendar_id;
ALTER TABLE profiles DROP COLUMN IF EXISTS google_refresh_token;
ALTER TABLE profiles DROP COLUMN IF EXISTS google_calendar_connected;
