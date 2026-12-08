-- Add "Qual é seu principal produto?" + split LinkedIn into personal/company
-- to mirror the existing Instagram split.
ALTER TABLE maestro.attendee_profiles
  RENAME COLUMN linkedin_url TO linkedin_personal;

ALTER TABLE maestro.attendee_profiles
  ADD COLUMN linkedin_company TEXT,
  ADD COLUMN main_product     TEXT;
