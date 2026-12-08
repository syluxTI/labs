-- Remove legacy Vanguard transcript cron jobs.
--
-- These three jobs are redundant with the unified poller
-- `vanguard-poll-meeting-transcripts` (which already fans out to
-- fetch-meeting-artifacts + generate-meeting-ata internally with its own
-- service-role key) and were failing with HTTP 401 anyway, because their
-- bearer token came from a missing GUC (`app.settings.service_role_key`) or a
-- stale vault secret (`service_role_key`) that no longer matches the function's
-- SUPABASE_SERVICE_ROLE_KEY env. Unschedule them so they stop generating 401
-- noise; transcript fetching + ATA drafting continue via the unified pollers
-- (jobs `core-poll-meeting-transcripts` and `vanguard-poll-meeting-transcripts`).
--
-- Idempotent: only unschedule jobs that currently exist.
DO $$
DECLARE
  job_name text;
BEGIN
  FOREACH job_name IN ARRAY ARRAY[
    'fetch-meeting-artifacts',
    'fetch-meeting-artifacts-sweep',
    'generate-meeting-ata-sweep'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = job_name) THEN
      PERFORM cron.unschedule(job_name);
    END IF;
  END LOOP;
END $$;
