-- Remove google_business_url from attendee_profiles.
-- The column was dropped in production via dashboard (commit eee063f); this
-- migration formalises the change so local dev and future deploys stay in sync.
ALTER TABLE maestro.attendee_profiles
  DROP COLUMN IF EXISTS google_business_url;
