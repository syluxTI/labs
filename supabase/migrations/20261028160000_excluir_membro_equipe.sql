-- Exclusão de membro da equipe interna (Hub › Usuários › Equipe › lixeira).
--
-- Hoje a conta de um consultor/CS não consegue ser apagada: ~35 FKs para
-- auth.users / shared.profiles sem ON DELETE (NO ACTION) ou RESTRICT fazem o
-- `auth.admin.deleteUser` falhar com 23503 assim que a pessoa aprovou um
-- documento, mediu um KPI ou atendeu uma reunião. E a edge function
-- `delete-user` foi escrita para CLIENTE: não toca em carteira, gestor(a) da
-- consultoria, pools, especialidades, bloqueios de agenda, engajamentos CORE.
--
-- Duas partes:
--
--  1. Colunas de AUDITORIA ("quem fez": created_by, approved_by, measured_by,
--     granted_by, sender_id…) passam a ON DELETE SET NULL. O registro fica,
--     sem autor — igual às dezenas de colunas que já eram SET NULL. As que
--     eram NOT NULL ficam nullable. As colunas de HOST de reunião
--     (consulting_sessions.consultant_id, core.meetings.consultant_user_id,
--     academia.meetings.consultant_user_id) só deixam de ser NOT NULL: a FK
--     continua bloqueando um DELETE avulso — é a função abaixo que anula o
--     histórico, DEPOIS de garantir que não há reunião futura.
--
--  2. `public.offboard_staff_user(uuid)`: numa transação, confere o que
--     impede a saída (último admin, reuniões futuras ainda não transferidas,
--     matrícula na Academia, dono(a) de engajamento CORE), apaga toda
--     distribuição de responsabilidade e o acesso, e devolve um resumo. A
--     edge function `delete-user` (scope "staff") chama a função e depois
--     apaga o usuário do auth (shared.profiles e o resto caem em cascata).

-- ---------------------------------------------------------------------------
-- 1) FKs de auditoria → ON DELETE SET NULL
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  alvo record;
  con  record;
BEGIN
  FOR alvo IN
    SELECT * FROM (VALUES
      -- já nullable: só muda a ação da FK
      ('academia', 'diagnostico_sessoes', 'relatorio_approved_by', false),
      ('academia', 'meetings',            'ata_approved_by',       false),
      ('atlas',    'program_state',       'updated_by',            false),
      ('core',     'artifacts',           'signed_by',             false),
      ('core',     'cycles',              'consultant_user_id',    false),
      ('core',     'cycles',              'cs_user_id',            false),
      ('core',     'cycles',              'execucao_concluida_by', false),
      ('core',     'engagements',         'cs_user_id',            false),
      ('core',     'onboarding_documents','approved_by',           false),
      ('maestro',  'enrollment_events',   'created_by',            false),
      ('maestro',  'program_state',       'updated_by',            false),
      ('public',   'chat_ai_suggestions', 'dismissed_by',          false),
      ('public',   'chat_ai_suggestions', 'recommended_consultant_id', false),
      ('public',   'chat_participants',   'added_by',              false),
      ('public',   'consulting_sessions', 'ata_approved_by',       false),
      ('public',   'consulting_sessions', 'nps_unlocked_by',       false),
      ('salus',    'program_state',       'updated_by',            false),
      ('shared',   'users_companies',     'granted_by',            false),
      ('vanguard', 'kr_evidence_feedback','created_by',            false),
      ('vanguard', 'kr_evidence_review',  'evidence_reviewed_by',  false),
      -- NOT NULL hoje: passa a aceitar NULL ("autor removido")
      ('core',     'artifacts',           'created_by',            true),
      ('core',     'kpi_measurements',    'measured_by',           true),
      ('core',     'leader_contacts',     'added_by',              true),
      ('core',     'meetings',            'scheduled_by',          true),
      ('core',     'onboarding_documents','uploaded_by',           true),
      ('public',   'client_invites',      'sent_by',               true),
      ('academia', 'mensagens',           'sender_id',             true)
    ) AS t(sch, tbl, col, drop_not_null)
  LOOP
    IF to_regclass(format('%I.%I', alvo.sch, alvo.tbl)) IS NULL THEN
      RAISE NOTICE 'offboard: % . % não existe aqui, pulando', alvo.sch, alvo.tbl;
      CONTINUE;
    END IF;

    -- A FK de coluna única que aponta para auth.users(id) ou shared.profiles(id).
    SELECT c.conname,
           format('%s.%s', rn.nspname, rc.relname) AS ref
      INTO con
      FROM pg_constraint c
      JOIN pg_class rc ON rc.oid = c.confrelid
      JOIN pg_namespace rn ON rn.oid = rc.relnamespace
     WHERE c.contype = 'f'
       AND c.conrelid = format('%I.%I', alvo.sch, alvo.tbl)::regclass
       AND array_length(c.conkey, 1) = 1
       AND c.conkey[1] = (SELECT attnum FROM pg_attribute
                           WHERE attrelid = c.conrelid AND attname = alvo.col)
       AND ((rn.nspname = 'auth' AND rc.relname = 'users')
            OR (rn.nspname = 'shared' AND rc.relname = 'profiles'))
     LIMIT 1;

    IF con.conname IS NULL THEN
      RAISE NOTICE 'offboard: %.%.% sem FK para usuário, pulando', alvo.sch, alvo.tbl, alvo.col;
    ELSE
      -- Mesmo nome: embeds do PostgREST (profiles!<conname>) continuam válidos.
      EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT %I', alvo.sch, alvo.tbl, con.conname);
      EXECUTE format(
        'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s(id) ON DELETE SET NULL',
        alvo.sch, alvo.tbl, con.conname, alvo.col, con.ref
      );
    END IF;

    IF alvo.drop_not_null THEN
      EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I DROP NOT NULL', alvo.sch, alvo.tbl, alvo.col);
    END IF;
  END LOOP;
END $$;

-- Host de reunião: fica nullable, FK intacta (NO ACTION / RESTRICT seguem
-- protegendo contra um DELETE que não passou pela função).
ALTER TABLE public.consulting_sessions ALTER COLUMN consultant_id DROP NOT NULL;
ALTER TABLE core.meetings ALTER COLUMN consultant_user_id DROP NOT NULL;
ALTER TABLE academia.meetings ALTER COLUMN consultant_user_id DROP NOT NULL;

COMMENT ON COLUMN public.consulting_sessions.consultant_id IS
  'Consultor(a) que atende. NULL só em histórico cujo(a) consultor(a) foi excluído(a) da equipe (offboard_staff_user).';
COMMENT ON COLUMN core.meetings.consultant_user_id IS
  'Host da reunião. NULL só em histórico cujo host foi excluído da equipe (offboard_staff_user).';
COMMENT ON COLUMN academia.meetings.consultant_user_id IS
  'Professor(a)/host. NULL só em histórico cujo host foi excluído da equipe (offboard_staff_user).';

-- ---------------------------------------------------------------------------
-- 2) offboard_staff_user: apaga distribuições + acesso, devolve resumo
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.offboard_staff_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_hoje    date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_futuras integer;
  v_n       integer;
  v_tmp     integer;
  v_resumo  jsonb := '{}'::jsonb;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Informe o usuário.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM shared.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Pessoa não encontrada.';
  END IF;

  -- Quem já perdeu os papéis (ex.: retry depois de o auth falhar) passa: a
  -- função é idempotente. Quem nunca foi da equipe não entra por aqui.
  IF NOT public.is_internal_staff(p_user_id)
     AND EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'A conta não é da equipe interna — use a exclusão de cliente.';
  END IF;

  -- Nunca deixar a plataforma sem admin.
  IF EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = p_user_id AND role = 'admin')
     AND NOT EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE role = 'admin' AND user_id <> p_user_id) THEN
    RAISE EXCEPTION 'Esta é a única conta admin da plataforma — promova outra pessoa antes.';
  END IF;

  -- Reuniões futuras ficam com quem atende: transferir antes (transfer-agendas).
  SELECT (SELECT count(*) FROM public.consulting_sessions
           WHERE consultant_id = p_user_id AND session_date >= v_hoje
             AND status IN ('scheduled', 'confirmed'))
       + (SELECT count(*) FROM core.meetings
           WHERE consultant_user_id = p_user_id AND session_date >= v_hoje
             AND status IN ('scheduled', 'confirmed'))
       + (SELECT count(*) FROM academia.meetings
           WHERE consultant_user_id = p_user_id AND session_date >= v_hoje
             AND status IN ('scheduled', 'confirmed'))
    INTO v_futuras;
  IF v_futuras > 0 THEN
    RAISE EXCEPTION 'A pessoa ainda atende % reunião(ões) futura(s). Transfira as agendas futuras antes de excluir (painel do consultor › Transferir agendas futuras).', v_futuras;
  END IF;

  -- Lado "aluno/cliente": raro em conta da equipe; não se resolve sozinho.
  IF EXISTS (SELECT 1 FROM academia.matriculas WHERE user_id = p_user_id)
     OR EXISTS (SELECT 1 FROM academia.meetings WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'A conta tem matrícula de aluno(a) na Academia — remova a matrícula antes.';
  END IF;
  IF EXISTS (SELECT 1 FROM core.engagements WHERE owner_user_id = p_user_id) THEN
    RAISE EXCEPTION 'A conta é dona de um engajamento CORE — troque o(a) dono(a) antes.';
  END IF;

  -- ---- Distribuições de responsabilidade ---------------------------------

  -- Carteira Vanguard (consultor/CS/comercial/suporte por empresa). O trigger
  -- da tabela já marca left_at no chat da empresa.
  DELETE FROM public.company_team_members WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('carteiras', v_n);

  -- Quem recebe o chat do cliente.
  UPDATE shared.companies SET chat_recipient_user_id = NULL
   WHERE chat_recipient_user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('chat_empresas', v_n);

  -- Gestor(a) da consultoria (convidado(a) em toda reunião).
  DELETE FROM shared.consultoria_gestores WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('gestor', v_n > 0);

  -- CORE: CS responsável por engajamento, consultor/CS por ciclo, participação.
  UPDATE core.engagements SET cs_user_id = NULL WHERE cs_user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('core_engajamentos', v_n);

  UPDATE core.cycles SET consultant_user_id = NULL WHERE consultant_user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE core.cycles SET cs_user_id = NULL WHERE cs_user_id = p_user_id;
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('core_ciclos', v_n + v_tmp);

  DELETE FROM core.engagement_participants WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('core_participacoes', v_n);

  -- Links de agendamento presos a esta pessoa como host.
  DELETE FROM core.booking_tokens WHERE host_user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('links_agendamento', v_n);

  -- Academia: CS de suporte das matrículas.
  UPDATE academia.matriculas SET cs_user_id = NULL WHERE cs_user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('academia_matriculas', v_n);

  -- Pools (rodízio de CS do CORE e da Academia, pool de diagnóstico).
  DELETE FROM core.cs_pool WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  DELETE FROM academia.cs_pool WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_n := v_n + v_tmp;
  DELETE FROM core.diagnostico_pool WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('pools', v_n + v_tmp);

  -- Especialidades (distribuição por pilar/área).
  DELETE FROM shared.consultant_specialties WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('especialidades', v_n);

  -- Agenda própria: bloqueios e feriados.
  DELETE FROM shared.consultant_blocked_times WHERE consultant_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  DELETE FROM public.consultant_holiday_overrides WHERE consultant_id = p_user_id;
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('bloqueios_agenda', v_n + v_tmp);

  -- Cronograma de CS (eventos em que era convidado(a)).
  DELETE FROM vanguard.cs_cronograma_event_attendees WHERE consultant_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('cronograma_cs', v_n);

  -- Tarefas e sugestões apontando para a pessoa.
  UPDATE public.company_tasks SET assigned_to = NULL WHERE assigned_to = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('tarefas', v_n);

  UPDATE public.chat_ai_suggestions SET recommended_consultant_id = NULL
   WHERE recommended_consultant_id = p_user_id;

  -- Match: equipe das empresas.
  DELETE FROM match.team WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('match_equipes', v_n);

  -- ---- Histórico de reuniões: fica, sem host ------------------------------
  -- (futuras já foram barradas acima; o que sobra é realizado/cancelado/falta
  -- ou agendamento vencido.)
  UPDATE public.consulting_sessions SET consultant_id = NULL WHERE consultant_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE core.meetings SET consultant_user_id = NULL WHERE consultant_user_id = p_user_id;
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_n := v_n + v_tmp;
  UPDATE academia.meetings SET consultant_user_id = NULL WHERE consultant_user_id = p_user_id;
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('reunioes_historico', v_n + v_tmp);

  -- ---- Acesso --------------------------------------------------------------
  DELETE FROM shared.user_roles_v2 WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('papeis', v_n);

  DELETE FROM shared.users_companies WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('empresas_vinculadas', v_n);

  DELETE FROM vanguard.user_onboarding WHERE user_id = p_user_id;

  RETURN v_resumo;
END;
$$;

COMMENT ON FUNCTION public.offboard_staff_user(uuid) IS
  'Exclusão de membro da equipe interna: barra (último admin, reuniões futuras, matrícula Academia, dono CORE), apaga carteiras/gestor/pools/especialidades/bloqueios/engajamentos/papéis e anula o host do histórico de reuniões. Chamada pela edge function delete-user (scope staff), que em seguida apaga o auth.user. Devolve o resumo do que saiu.';

REVOKE ALL ON FUNCTION public.offboard_staff_user(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.offboard_staff_user(uuid) TO service_role;
