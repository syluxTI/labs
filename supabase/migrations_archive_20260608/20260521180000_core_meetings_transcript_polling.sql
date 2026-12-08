-- Phase 2 of CORE Diagnostic Pipeline: transcript ingestion poller.
--
-- Adds columns to core.meetings to track transcript-pull state, a partial
-- index to keep the poller cheap, and a pg_cron job that fires the
-- core-poll-meeting-transcripts edge function every 5 minutes.

alter table core.meetings
  add column if not exists transcript_entries jsonb,
  add column if not exists transcript_pulled_at timestamptz,
  add column if not exists transcript_status text;

comment on column core.meetings.transcript_entries is
  'Structured transcript: array of { participant, text, startTime }. Populated by core-fetch-meeting-artifacts.';
comment on column core.meetings.transcript_pulled_at is
  'Most recent successful (or attempted) transcript fetch. NULL means never pulled.';
comment on column core.meetings.transcript_status is
  'Pull state: NULL (never tried), processing, ready, not_available, failed.';

-- Partial index — the poller only scans rows with transcript_status NULL
-- or "processing", and the same predicate appears in WHERE clauses.
create index if not exists meetings_transcript_pending_idx
  on core.meetings (session_date)
  where transcript is null and status <> 'cancelled' and kind in ('entrevista_dono','entrevista_lider');

-- pg_cron job: scan past CORE meetings every 5 minutes and trigger
-- core-poll-meeting-transcripts. The edge function decides which rows to
-- pull (paged + bounded), so this cron just keeps the pulse going.
--
-- Pattern mirrors fetch-meeting-artifacts-sweep — vault.secrets holds the
-- service_role_key used as the Bearer token for self-invocation.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'core-poll-meeting-transcripts') then
    perform cron.unschedule('core-poll-meeting-transcripts');
  end if;

  perform cron.schedule(
    'core-poll-meeting-transcripts',
    '*/5 * * * *',
    $cron$
      select net.http_post(
        url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/core-poll-meeting-transcripts',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (
            select decrypted_secret from vault.decrypted_secrets
            where name = 'service_role_key' limit 1
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
    $cron$
  );
end$$;
