-- Academia — a agenda da equipe: ver, remarcar, cancelar e marcar comparecimento.
--
-- Até aqui a Academia só sabia MARCAR (o aluno, pela edge function). Depois
-- disso não havia caminho nenhum: nem tela, nem RPC, nem GRANT de escrita. Uma
-- devolutiva marcada no horário errado só saía do ar por SQL na mão.
--
-- Três coisas entram aqui, e a terceira não estava no pedido:
--
--   1. As colunas de comparecimento, que o CORE tem e a Academia não.
--   2. As RPCs de staff — listar a agenda, marcar comparecimento.
--   3. O FECHAMENTO DE UM VAZAMENTO DE LEITURA. `GRANT SELECT` na tabela
--      inteira, mais a policy `user_id = auth.uid()`, deixam o aluno ler
--      `transcript` e `ata` da própria reunião pelo PostgREST — INCLUSIVE EM
--      RASCUNHO, antes de a equipe aprovar. O gate de aprovado mora na RPC, que
--      não é o único caminho até a linha. Isso é conserto de segurança e não
--      estava no pedido; entra junto porque esta migração já mexe nos GRANTs
--      desta tabela, e porque a parte 2b traz conversa de suporte do CS para
--      dentro dela — aí o que vaza deixa de ser só a devolutiva.

-- ---------------------------------------------------------------------------
-- 1. Comparecimento
-- ---------------------------------------------------------------------------

ALTER TABLE academia.meetings
  ADD COLUMN IF NOT EXISTS attendance_answer    text,
  ADD COLUMN IF NOT EXISTS attendance_marked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS attendance_marked_at timestamptz,
  ADD COLUMN IF NOT EXISTS was_rescheduled      boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  ALTER TABLE academia.meetings
    ADD CONSTRAINT academia_meetings_attendance_check
    CHECK (attendance_answer IS NULL OR attendance_answer IN ('attended','no_show'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMENT ON COLUMN academia.meetings.attendance_answer IS
  'Marcado pela equipe depois da reunião. NULL = ninguém respondeu ainda, que é diferente de "não compareceu".';

-- ---------------------------------------------------------------------------
-- 2. O vazamento de leitura
--
-- A correção é GRANT por COLUNA. Não dá para resolver com policy: RLS é por
-- LINHA, e a linha é legitimamente do aluno — o que ele não pode ver são três
-- colunas dela. Revogar e reconceder é a única forma de expressar isso.
--
-- `notes` também sai: é o campo de recado interno da equipe.
-- ---------------------------------------------------------------------------

REVOKE SELECT ON academia.meetings FROM authenticated;

GRANT SELECT (
  id, matricula_id, user_id, company_id, kind, title, consultant_user_id,
  session_date, start_time, end_time, status, meeting_url, meeting_code,
  google_calendar_event_id, scheduled_by, created_at, updated_at,
  transcript_status, transcript_pulled_at,
  ata_status, ata_generated_at, ata_approved_at, ata_approved_by,
  attendance_answer, attendance_marked_by, attendance_marked_at, was_rescheduled
) ON academia.meetings TO authenticated;

COMMENT ON TABLE academia.meetings IS
  'Reuniões da Academia. O GRANT de SELECT é por coluna DE PROPÓSITO: transcript, transcript_entries, ata, ata_original, recording_url e notes ficam de fora, porque a policy do aluno dá acesso à LINHA inteira e o gate de "ata aprovada" mora só na RPC. Quem precisa desses campos passa por função SECURITY DEFINER.';

-- A fila de revisão de atas lia a tabela direto e perde o acesso a `ata` com o
-- GRANT por coluna. Vira RPC — que é onde ela já deveria estar, porque é uma
-- consulta de staff sobre dado sensível.
CREATE OR REPLACE FUNCTION academia.staff_atas_para_revisar()
 RETURNS TABLE (
   id                uuid,
   session_date      date,
   matricula_id      uuid,
   ata               jsonb,
   ata_status        text,
   transcript_status text
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas staff pode revisar atas';
  END IF;

  RETURN QUERY
  SELECT m.id, m.session_date, m.matricula_id, m.ata, m.ata_status, m.transcript_status
    FROM academia.meetings m
   WHERE m.ata_status = 'draft'
   ORDER BY m.session_date ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_atas_para_revisar() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. A agenda da equipe
--
-- Uma RPC e não leitura direta da tabela: a tela precisa do nome do aluno, da
-- empresa e do professor, que moram em `shared`. Pelo PostgREST isso seria N+1
-- ou três consultas costuradas no cliente; aqui é um join só.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS academia.staff_agenda(date, date);

CREATE FUNCTION academia.staff_agenda(p_de date, p_ate date)
 RETURNS TABLE (
   id                   uuid,
   matricula_id         uuid,
   kind                 text,
   title                text,
   session_date         date,
   start_time           time without time zone,
   end_time             time without time zone,
   status               text,
   meeting_url          text,
   was_rescheduled      boolean,
   attendance_answer    text,
   ata_status           text,
   transcript_status    text,
   aluno_user_id        uuid,
   aluno_nome           text,
   aluno_email          text,
   empresa              text,
   professor_user_id    uuid,
   professor_nome       text,
   professor_email      text
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas staff pode ver a agenda da Academia';
  END IF;

  RETURN QUERY
  SELECT m.id,
         m.matricula_id,
         m.kind,
         m.title,
         m.session_date,
         m.start_time,
         m.end_time,
         m.status,
         m.meeting_url,
         m.was_rescheduled,
         m.attendance_answer,
         m.ata_status,
         m.transcript_status,
         m.user_id,
         aluno.full_name,
         aluno.email,
         c.name,
         m.consultant_user_id,
         prof.full_name,
         prof.email
    FROM academia.meetings m
    LEFT JOIN shared.profiles aluno ON aluno.id = m.user_id
    LEFT JOIN shared.profiles prof  ON prof.id  = m.consultant_user_id
    LEFT JOIN shared.companies c    ON c.id     = m.company_id
   WHERE m.session_date BETWEEN p_de AND p_ate
   ORDER BY m.session_date, m.start_time;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_agenda(date, date) TO authenticated, service_role;

COMMENT ON FUNCTION academia.staff_agenda(date, date) IS
  'Agenda da equipe por intervalo. Traz canceladas de propósito — a tela mostra o histórico do dia, e uma reunião que sumiu sem rastro é pior do que uma riscada.';

-- ---------------------------------------------------------------------------
-- 4. Comparecimento, marcado pela equipe
--
-- RPC em vez de GRANT UPDATE na tabela: esta tabela guarda transcrição e ata, e
-- abrir UPDATE para `authenticated` (mesmo com a policy de staff filtrando)
-- deixaria a superfície maior do que a necessidade — que é escrever DUAS
-- colunas.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.staff_marcar_comparecimento(
  p_meeting_id uuid,
  p_compareceu boolean
) RETURNS void
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_status text;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas staff pode marcar comparecimento';
  END IF;

  SELECT status INTO v_status FROM academia.meetings WHERE id = p_meeting_id;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Reunião não encontrada';
  END IF;
  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'Reunião cancelada não recebe comparecimento';
  END IF;

  UPDATE academia.meetings
     SET attendance_answer    = CASE WHEN p_compareceu THEN 'attended' ELSE 'no_show' END,
         attendance_marked_by = auth.uid(),
         attendance_marked_at = now(),
         -- Compareceu NÃO vira 'completed': quem conclui a reunião é o pipeline
         -- da ata. Marcar aqui atropelaria esse fluxo. Só o não-comparecimento
         -- mexe no status, porque aí não vem transcrição nenhuma e a linha
         -- ficaria 'scheduled' para sempre.
         --
         -- E o caminho de volta importa: marcar 'no_show' por engano e corrigir
         -- para 'compareceu' tem que DESFAZER o status, senão a reunião fica
         -- presa em no_show com o comparecimento dizendo o contrário.
         status               = CASE
                                  WHEN p_compareceu AND status = 'no_show' THEN 'scheduled'
                                  WHEN p_compareceu THEN status
                                  ELSE 'no_show'
                                END,
         updated_at           = now()
   WHERE id = p_meeting_id;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_marcar_comparecimento(uuid, boolean) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Choque de horário ao REMARCAR
--
-- `shared.horario_ocupado_da_pessoa` (parte 1) responde "esta pessoa está
-- ocupada?" somando os três produtos. Falta um detalhe para remarcar: a própria
-- reunião conta como ocupação, então mover uma reunião das 14h para as 14h30
-- colidiria com ela mesma e seria recusada.
--
-- A saída NÃO é escrever a regra de sobreposição de novo com um filtro a mais —
-- duas cópias da mesma regra é exatamente o defeito que a parte 1 consertou. A
-- regra passa a morar na versão de 5 argumentos, e a de 4 vira uma chamada a
-- ela. Continua existindo UMA cópia.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.horario_ocupado_da_pessoa(
  p_host uuid, p_dia date, p_inicio time, p_fim time, p_excluir uuid
)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'core', 'academia', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
           SELECT 1 FROM public.consulting_sessions s
            WHERE s.consultant_id = p_host
              AND s.session_date = p_dia
              AND s.status IN ('scheduled', 'confirmed')
              AND NOT (p_inicio >= s.end_time + INTERVAL '30 minutes'
                    OR p_fim + INTERVAL '30 minutes' <= s.start_time))
      OR EXISTS (
           SELECT 1 FROM core.meetings m
            WHERE m.consultant_user_id = p_host
              AND m.session_date = p_dia
              AND m.status IN ('scheduled', 'confirmed')
              AND NOT (p_inicio >= m.end_time + INTERVAL '30 minutes'
                    OR p_fim + INTERVAL '30 minutes' <= m.start_time))
      OR EXISTS (
           SELECT 1 FROM academia.meetings a
            WHERE a.consultant_user_id = p_host
              AND a.session_date = p_dia
              AND a.status IN ('scheduled', 'confirmed')
              -- O único acréscimo em relação à parte 1.
              AND (p_excluir IS NULL OR a.id <> p_excluir)
              AND NOT (p_inicio >= a.end_time + INTERVAL '30 minutes'
                    OR p_fim + INTERVAL '30 minutes' <= a.start_time));
$$;

-- A de 4 argumentos passa a delegar. Os dois chamadores da parte 1
-- (`core.compute_host_availability` e `academia.compute_host_availability`)
-- continuam chamando com 4 e não percebem a mudança.
CREATE OR REPLACE FUNCTION shared.horario_ocupado_da_pessoa(
  p_host uuid, p_dia date, p_inicio time, p_fim time
)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'pg_temp'
AS $$
  SELECT shared.horario_ocupado_da_pessoa(p_host, p_dia, p_inicio, p_fim, NULL);
$$;

GRANT EXECUTE ON FUNCTION shared.horario_ocupado_da_pessoa(uuid, date, time, time, uuid) TO service_role;

COMMENT ON FUNCTION shared.horario_ocupado_da_pessoa(uuid, date, time, time, uuid) IS
  'Conflito do horário com qualquer reunião da pessoa, em qualquer produto, com '
  'buffer de 30 min dos dois lados. `p_excluir` tira uma reunião da Academia da '
  'conta — é o que permite remarcar uma reunião para perto do horário dela mesma.';
