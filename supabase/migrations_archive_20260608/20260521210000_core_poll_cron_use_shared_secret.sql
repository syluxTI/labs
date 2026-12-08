-- The pg_cron self-invocation for core-poll-meeting-transcripts initially
-- used vault.secrets `service_role_key` (matching Vanguard's pattern), but
-- that entry on this project isn't a valid JWT and the gateway 401s every
-- call. Switch to a dedicated shared secret `core_poll_cron_secret` that
-- lives in BOTH the vault (for the cron command) AND the Supabase Function
-- env (`CORE_POLL_CRON_SECRET`, set via `supabase secrets set`). The edge
-- functions accept either that secret or the env service-role key.
--
-- This migration only rewires the cron command — the secret itself must
-- be present in vault.secrets ahead of time (set out-of-band).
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
            where name = 'core_poll_cron_secret' limit 1
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
    $cron$
  );
end$$;
