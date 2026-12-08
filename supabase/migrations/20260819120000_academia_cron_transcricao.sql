-- Academia — agenda o cron da transcrição/ata da devolutiva.
--
-- POR QUE UMA MIGRAÇÃO NOVA, e não "reaplicar a antiga": o bloco equivalente
-- em 20260814220000_academia_transcricao_ata.sql já rodou na produção e, como o
-- segredo ainda não existia no vault, ele saiu pelo `RETURN` com um NOTICE e
-- NÃO agendou nada. Migração aplicada não roda de novo — então a correção
-- precisa de um arquivo próprio.
--
-- O sintoma que isso deixou por cinco dias: as reuniões da Academia nunca
-- teriam transcrição buscada. CORE e Vanguard têm o job `*/5`; a Academia era
-- o único produto com a esteira montada e sem o gatilho.
--
-- O segredo (`academia_poll_cron_secret` no vault) foi criado manualmente na
-- produção em 19/08/2026, com o MESMO valor do env `ACADEMIA_POLL_CRON_SECRET`
-- das edge functions — é essa igualdade que a função checa em
-- academia-poll-meeting-transcripts/index.ts:44. Trocar um sem o outro derruba
-- o job para 401 silencioso.
--
-- Continua NÃO inventando segredo: sem ele no vault, segue sem agendar. Um job
-- que responde 401 para sempre é pior do que job nenhum, porque parece que
-- existe.
DO $$
DECLARE
  v_secret text;
  v_url text := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/academia-poll-meeting-transcripts';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron ausente (stack local) — cron não agendado.';
    RETURN;
  END IF;

  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'academia_poll_cron_secret' LIMIT 1;

  IF v_secret IS NULL THEN
    RAISE NOTICE 'Secret academia_poll_cron_secret ausente — cron NÃO agendado. Crie no vault e reaplique.';
    RETURN;
  END IF;

  -- Idempotente: desagenda antes de agendar, para reaplicar sem duplicar o job.
  PERFORM cron.unschedule('academia-poll-meeting-transcripts')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'academia-poll-meeting-transcripts');

  PERFORM cron.schedule(
    'academia-poll-meeting-transcripts',
    '*/5 * * * *',
    format(
      $cron$
        SELECT net.http_post(
          url := %L,
          headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || %L),
          body := '{}'::jsonb,
          timeout_milliseconds := 60000
        );
      $cron$, v_url, v_secret)
  );

  RAISE NOTICE 'Cron academia-poll-meeting-transcripts agendado a cada 5 minutos.';
END;
$$;
