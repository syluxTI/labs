-- Job academia-poll-meeting-transcripts: o segredo passa a ser lido do vault a
-- cada execução, e não mais gravado por extenso no comando do job.
--
-- A 20260819120000 lia `academia_poll_cron_secret` do vault NO MOMENTO em que
-- rodava e concatenava o VALOR no comando — o segredo ficava legível em
-- cron.job para quem tivesse acesso ao banco. Agora o comando lê o vault na
-- execução, igual aos outros jobs (clint-poll, core-poll, clicksign...).
-- Mesmo nome, mesma frequência, mesma URL, mesmo corpo e timeout: só muda de
-- onde o Authorization vem. O dono do job em produção é o postgres (o mesmo
-- papel que aplica as migrations), então cron.schedule substitui o job em vez
-- de criar outro.
--
-- Igual à original: sem o segredo no vault, não agenda (um banco novo ou o
-- stack local não passam a chamar produção a cada 5 minutos).
--
-- DEPOIS DE APLICAR, troque o valor do segredo — o antigo ficou exposto no
-- comando do job. O mesmo valor novo vai em dois lugares:
--   1. vault:  select vault.update_secret(
--                (select id from vault.secrets where name = 'academia_poll_cron_secret'),
--                '<novo valor>');
--   2. função: supabase secrets set ACADEMIA_POLL_CRON_SECRET=<novo valor> --project-ref <ref>

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'academia_poll_cron_secret') then
    raise notice 'Secret academia_poll_cron_secret ausente — cron NÃO agendado. Crie no vault e reaplique.';
    return;
  end if;

  perform cron.schedule(
    'academia-poll-meeting-transcripts',
    '*/5 * * * *',
    $cron$
      select net.http_post(
        url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/academia-poll-meeting-transcripts',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'academia_poll_cron_secret'
            limit 1
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
    $cron$
  );
end $$;
