do $$
begin
  if exists (select 1 from cron.job where jobname = 'maestro-metrics-sync-weekly') then
    perform cron.unschedule('maestro-metrics-sync-weekly');
  end if;

  perform cron.schedule(
    'maestro-metrics-sync-weekly',
    '0 6 * * 1',
    $cron$
      select net.http_post(
        url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/maestro-metrics-sync',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || coalesce(
            (select decrypted_secret from vault.decrypted_secrets
             where name = 'maestro_metrics_cron_secret' limit 1),
            ''
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 300000
      );
    $cron$
  );
end$$;

CREATE INDEX IF NOT EXISTS idx_maestro_metric_connections_status_sync
  ON maestro.metric_connections (status, last_sync_at);
