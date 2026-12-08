-- Track per-user consumption of the one-shot profile edit allowance.
-- Default 0 = never edited via /maestro/editar-dados. The page guards on
-- profile_edits_used >= 1 and the header CTA hides once consumed.
ALTER TABLE maestro.attendee_profiles
  ADD COLUMN IF NOT EXISTS profile_edits_used INTEGER NOT NULL DEFAULT 0;
