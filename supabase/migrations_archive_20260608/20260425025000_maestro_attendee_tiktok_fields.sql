-- Add TikTok handle columns to attendee_profiles, mirroring the Instagram
-- enterprise/personal split so the gating UX in /maestro/tiktok can lock the
-- user to their saved handle(s).
ALTER TABLE maestro.attendee_profiles
  ADD COLUMN IF NOT EXISTS tiktok_enterprise TEXT,
  ADD COLUMN IF NOT EXISTS tiktok_personal TEXT;
