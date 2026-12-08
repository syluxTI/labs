-- Add was_rescheduled flag to track reschedule history on the NEW session
-- instead of keeping cancelled sessions around.
ALTER TABLE consulting_sessions
  ADD COLUMN IF NOT EXISTS was_rescheduled boolean NOT NULL DEFAULT false;

-- Backfill: mark existing sessions that were created from a reschedule.
-- Any session whose type+kr combo also has a cancelled sibling is a reschedule.
-- Wrapped in a guard so it skips on a fresh local stack where the
-- consulting_sessions.kr_number column was added out-of-band on production
-- and isn't in migration history yet.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'consulting_sessions'
      AND column_name = 'kr_number'
  ) THEN
    UPDATE consulting_sessions cs
    SET was_rescheduled = true
    WHERE cs.status IN ('scheduled', 'confirmed', 'completed')
      AND EXISTS (
        SELECT 1 FROM consulting_sessions old
        WHERE old.company_id = cs.company_id
          AND old.session_type = cs.session_type
          AND old.status = 'cancelled'
          AND COALESCE(old.kr_number, -1) = COALESCE(cs.kr_number, -1)
      );
  END IF;
END $$;

-- Now delete old cancelled sessions (they are no longer needed)
DELETE FROM consulting_sessions WHERE status = 'cancelled';
