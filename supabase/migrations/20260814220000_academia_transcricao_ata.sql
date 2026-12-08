-- Academia do Gestor — transcrição e ata da devolutiva (RF12, RF13, RN08).
--
-- A devolutiva é a entrega principal do programa: 1 hora em que o consultor
-- apresenta o plano de 6 meses. Sem ata, o que foi combinado ali vive só na
-- memória de duas pessoas.
--
-- O QUE JÁ ESTAVA PRONTO, E POR QUE ISTO É BARATO
--
-- `academia-create-meeting` cria o Meet com `createMeetSpaceWithTranscription`,
-- ou seja **os Meets da Academia já nascem com transcrição ligada**. Sem isso
-- não haveria o que buscar e o custo seria outro. E `academia.meetings` já
-- guarda `meeting_code` e `google_calendar_event_id`, que são as duas chaves
-- para achar a conferência depois.
--
-- SOBRE A RF12 AO PÉ DA LETRA
--
-- O briefing pede GRAVAÇÃO de toda reunião. Neste ambiente a gravação nunca é
-- ligada automaticamente — só a transcrição. O que entra aqui é transcrição +
-- ata; gravação automática é investigação à parte, e pode não ser possível pela
-- API do Meet.

-- ============================================================================
-- 1) Onde a transcrição e a ata moram
-- ============================================================================

ALTER TABLE academia.meetings
  ADD COLUMN IF NOT EXISTS transcript           text,
  ADD COLUMN IF NOT EXISTS transcript_entries   jsonb,
  ADD COLUMN IF NOT EXISTS transcript_pulled_at timestamptz,
  ADD COLUMN IF NOT EXISTS transcript_status    text,
  ADD COLUMN IF NOT EXISTS recording_url        text,
  -- A ata em si. `ata_original` guarda o que a IA escreveu antes de qualquer
  -- edição humana — é o que permite comparar depois e entender o que o
  -- consultor mudou.
  ADD COLUMN IF NOT EXISTS ata                  jsonb,
  ADD COLUMN IF NOT EXISTS ata_original         jsonb,
  ADD COLUMN IF NOT EXISTS ata_status           text,
  ADD COLUMN IF NOT EXISTS ata_generated_at     timestamptz,
  ADD COLUMN IF NOT EXISTS ata_approved_at      timestamptz,
  ADD COLUMN IF NOT EXISTS ata_approved_by      uuid REFERENCES auth.users(id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_academia_meetings_ata_status'
  ) THEN
    ALTER TABLE academia.meetings
      ADD CONSTRAINT ck_academia_meetings_ata_status
      CHECK (ata_status IS NULL OR ata_status IN ('generating','draft','approved','failed'));
  END IF;
END;
$$;

COMMENT ON COLUMN academia.meetings.ata_status IS
  'draft = escrita pela IA, invisível ao aluno. approved = o consultor revisou '
  'e liberou. É o mesmo portão humano das atas do Vanguard e do CORE.';

-- Índice para o poller achar o que falta sem varrer a tabela.
CREATE INDEX IF NOT EXISTS academia_meetings_transcript_pendente_idx
  ON academia.meetings (session_date)
  WHERE transcript IS NULL AND status IN ('scheduled','confirmed','completed');

-- ============================================================================
-- 2) O que o aluno enxerga
-- ============================================================================

-- A ata só chega ao aluno depois de aprovada.
--
-- Não é excesso de zelo: é texto escrito por IA sobre o negócio dele, a partir
-- de uma conversa de uma hora. O consultor lê antes — mesma regra que o
-- Vanguard e o CORE já aplicam às atas deles.
CREATE OR REPLACE FUNCTION academia.minha_ata_devolutiva()
 RETURNS TABLE(
   meeting_id uuid, session_date date, ata jsonb, aprovada_em timestamptz,
   consultor_nome text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.id, m.session_date, m.ata, m.ata_approved_at,
         COALESCE(p.full_name, 'Consultor BRL')
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.ata_status = 'approved'
     AND m.ata IS NOT NULL
   ORDER BY m.session_date DESC
   LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION academia.minha_ata_devolutiva() TO authenticated;

-- Aprovar é ação de quem conduziu — ou de qualquer staff, que é quem revisa.
CREATE OR REPLACE FUNCTION academia.aprovar_ata(p_meeting_id uuid, p_ata jsonb DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode aprovar a ata';
  END IF;

  UPDATE academia.meetings
     SET ata = COALESCE(p_ata, ata),
         ata_status = 'approved',
         ata_approved_at = now(),
         ata_approved_by = auth.uid()
   WHERE id = p_meeting_id
     AND ata IS NOT NULL
  RETURNING matricula_id INTO v_matricula;

  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Reunião sem ata para aprovar';
  END IF;

  PERFORM academia.log_evento(v_matricula, 'ata_aprovada', 'meetings', p_meeting_id, '{}'::jsonb);
END;
$$;

-- Reabrir devolve ao rascunho: some do aluno enquanto o consultor ajusta.
CREATE OR REPLACE FUNCTION academia.reabrir_ata(p_meeting_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode reabrir a ata';
  END IF;

  UPDATE academia.meetings
     SET ata_status = 'draft', ata_approved_at = NULL, ata_approved_by = NULL
   WHERE id = p_meeting_id;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.aprovar_ata(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.reabrir_ata(uuid) TO authenticated;

-- ============================================================================
-- 3) O poller
-- ============================================================================

-- Cron a cada 5 minutos, no padrão vivo do repositório
-- (20260813120000_clicksign_contract_extraction.sql).
--
-- SEGREDO DEDICADO, e não o `service_role_key` do vault: neste projeto aquele
-- valor NÃO bate com o env das edge functions, e o sintoma é um 401 silencioso
-- que já custou caro no CORE (o folclore está em
-- core-poll-meeting-transcripts/index.ts:39-48). Quem for depurar, leia isso
-- antes de mexer no código da função.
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
    -- Não inventa segredo: sem ele o job responderia 401 para sempre, o que é
    -- pior do que não existir. Criar o secret é passo manual de produção.
    RAISE NOTICE 'Secret academia_poll_cron_secret ausente — cron NÃO agendado. Crie no vault e reaplique.';
    RETURN;
  END IF;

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
END;
$$;
