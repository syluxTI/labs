-- Vanguard transcript ingestion poller (mirrors CORE's 20260521180000).
--
-- One pg_cron job makes the transcript → ATA pipeline fully automatic, so the
-- consultant no longer needs to mark the session completed or click "Buscar
-- Gravação". Each run the poller pulls pending Meet transcripts AND then drafts
-- ATAs for any transcript that just became ready (it fans out to
-- fetch-meeting-artifacts and generate-meeting-ata internally using its own
-- service-role key — see the edge function for why generation lives there
-- rather than in a second cron).
--
-- The cron self-invokes the poller using the shared `core_poll_cron_secret`
-- vault value as Bearer — the same secret the poller's CORE_POLL_CRON_SECRET
-- env is set to (the dedicated cron-auth secret the CORE poller also uses).

-- Partial index — the poller only scans past sessions that have a meeting_code,
-- aren't cancelled, and have no transcript yet. Keeps the scan cheap.
create index if not exists consulting_sessions_transcript_pending_idx
  on public.consulting_sessions (session_date)
  where transcript_text is null
    and status <> 'cancelled'
    and meeting_code is not null;

do $$
begin
  -- 1) Transcript fetch poller
  if exists (select 1 from cron.job where jobname = 'vanguard-poll-meeting-transcripts') then
    perform cron.unschedule('vanguard-poll-meeting-transcripts');
  end if;
  perform cron.schedule(
    'vanguard-poll-meeting-transcripts',
    '*/5 * * * *',
    $cron$
      select net.http_post(
        url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/vanguard-poll-meeting-transcripts',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (
            select decrypted_secret from vault.decrypted_secrets
            where name = 'core_poll_cron_secret' limit 1
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
    $cron$
  );
end$$;
