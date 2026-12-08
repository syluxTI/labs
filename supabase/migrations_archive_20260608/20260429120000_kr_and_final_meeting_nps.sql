-- ============================================================================
-- Extend nps_surveys to cover KR-level + reunião final NPS, and add an
-- unlock flag on consulting_sessions so the consultant can release the
-- survey to the client. Wrapped in a guard so a fresh local stack (where
-- nps_surveys was created out-of-band) skips this whole block instead of
-- failing.
-- ============================================================================
DO $$
BEGIN
  IF to_regclass('public.nps_surveys') IS NULL THEN
    RAISE NOTICE 'Skipping KR NPS columns: public.nps_surveys not present (local stack).';
    RETURN;
  END IF;

  -- 1. Expand survey_type CHECK to allow okr_1..5 and reuniao_final
  ALTER TABLE public.nps_surveys
    DROP CONSTRAINT IF EXISTS nps_surveys_survey_type_check;

  ALTER TABLE public.nps_surveys
    ADD CONSTRAINT nps_surveys_survey_type_check
    CHECK (survey_type IN (
      'consulting',
      'monitoria',
      'okr_1', 'okr_2', 'okr_3', 'okr_4', 'okr_5',
      'reuniao_final'
    ));

  -- 2. Link NPS to the specific KR (or final) session that triggered it.
  ALTER TABLE public.nps_surveys
    ADD COLUMN IF NOT EXISTS consulting_session_id uuid
      REFERENCES public.consulting_sessions(id) ON DELETE SET NULL;

  CREATE INDEX IF NOT EXISTS idx_nps_surveys_consulting_session
    ON public.nps_surveys(consulting_session_id)
    WHERE consulting_session_id IS NOT NULL;

  -- 3. One response per (session, user). Lets every member of a company
  --    answer once for the same KR meeting.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_nps_consulting_session_user'
  ) THEN
    ALTER TABLE public.nps_surveys
      ADD CONSTRAINT uq_nps_consulting_session_user UNIQUE (consulting_session_id, user_id);
  END IF;
END $$;

-- 4. Unlock flag + audit trail on consulting_sessions. Independent of
--    nps_surveys, so the guard above doesn't apply here.
ALTER TABLE public.consulting_sessions
  ADD COLUMN IF NOT EXISTS nps_unlocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS nps_unlocked_at timestamptz,
  ADD COLUMN IF NOT EXISTS nps_unlocked_by uuid REFERENCES auth.users(id);
