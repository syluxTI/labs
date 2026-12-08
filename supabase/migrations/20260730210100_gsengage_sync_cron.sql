-- pg_cron self-invocation for gsengage-sync, mirroring the clint-poll job.
--
-- Runs every minute: the push phase is cheap (one Clint read + up to
-- MAX_PUSHES_PER_RUN GS writes), and a minute of latency between a lead landing
-- in Clint and entering the cadence is the point of the integration.
--
-- PREREQUISITES — the job 401s (a harmless no-op) until BOTH are in place:
--   1. vault.secrets entry `gsengage_sync_cron_secret` (used by the command below)
--   2. the same value in the function env as GSENGAGE_SYNC_CRON_SECRET
--      (`supabase secrets set GSENGAGE_SYNC_CRON_SECRET=...`)
-- gsengage-sync fails closed without (2), so nothing is pushed until both are
-- deliberately set. That is the intended safety property: merging this
-- migration does not by itself start sending leads to the AI SDR.
--
-- Also required in the function env: GSENGAGE_API_KEY, CLINT_API_KEY, and
-- optionally GSENGAGE_RESPONSIBLE_ID (needed when the target cadence has
-- auto-distribution disabled, otherwise GS links the lead but starts no
-- prospection and nothing drives the Clint stage mirror).

do $$
begin
  if exists (select 1 from cron.job where jobname = 'gsengage-sync-every-min') then
    perform cron.unschedule('gsengage-sync-every-min');
  end if;

  perform cron.schedule(
    'gsengage-sync-every-min',
    '* * * * *',
    $cron$
      select net.http_post(
        url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/gsengage-sync',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || coalesce(
            (select decrypted_secret from vault.decrypted_secrets
             where name = 'gsengage_sync_cron_secret' limit 1),
            ''
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
    $cron$
  );
end$$;
