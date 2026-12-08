-- ============================================================================
-- Add survey_type to nps_surveys to distinguish consulting vs monitoria NPS,
-- plus monitoria-specific columns. Wrapped in a guard so a fresh local stack
-- (where nps_surveys was created out-of-band on production and isn't in
-- migration history) skips this whole block instead of failing.
-- ============================================================================
DO $$
BEGIN
  IF to_regclass('public.nps_surveys') IS NULL THEN
    RAISE NOTICE 'Skipping monitoria NPS columns: public.nps_surveys not present (local stack).';
    RETURN;
  END IF;

  ALTER TABLE public.nps_surveys
    ADD COLUMN IF NOT EXISTS survey_type TEXT NOT NULL DEFAULT 'consulting'
      CHECK (survey_type IN ('consulting', 'monitoria')),
    ADD COLUMN IF NOT EXISTS monitoria_id UUID REFERENCES public.monitorias(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS feedback_extra TEXT;

  DROP INDEX IF EXISTS public.nps_surveys_company_unique;

  ALTER TABLE public.nps_surveys ALTER COLUMN satisfaction_score DROP NOT NULL;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_nps_monitoria_user'
  ) THEN
    ALTER TABLE public.nps_surveys
      ADD CONSTRAINT uq_nps_monitoria_user UNIQUE (monitoria_id, user_id);
  END IF;

  CREATE INDEX IF NOT EXISTS idx_nps_surveys_monitoria
    ON public.nps_surveys(monitoria_id) WHERE monitoria_id IS NOT NULL;
END $$;
