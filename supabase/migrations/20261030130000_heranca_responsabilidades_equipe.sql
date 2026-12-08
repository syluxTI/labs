-- Herança de responsabilidades quando alguém sai da equipe.
--
-- A exclusão de membro (20261028160000, offboard_staff_user) apagava as
-- carteiras, o chat das empresas e os vínculos do CORE sem passar para
-- ninguém, e anulava o host do histórico de reuniões do Vanguard. Como a
-- carteira do consultor no Vanguard é derivada das reuniões (lista de
-- Empresas, Admin › Carteiras), a empresa sumia da lista de todo mundo.
-- E quem saiu sem ser excluído (papel removido ou perfil inativo) continuava
-- como consultor/CS das empresas — ex.: CS inativa com 19 carteiras.
--
-- Agora tudo que é da empresa passa para quem herda, escolhido pelo admin:
--
--   * `_transferir_responsabilidades(de, para)` — interna: carteira
--     (company_team_members), histórico de reuniões do Vanguard (é a carteira
--     do consultor; as FUTURAS já mudaram de host pelo transfer-agendas, que
--     atualiza o Google), destinatário do chat, CS de engajamento e ciclos
--     ativos do CORE, CS de matrícula da Academia e tarefas abertas.
--   * `offboard_staff_user(p_user_id, p_successor_id)` — a exclusão passa a
--     exigir quem herda sempre que a pessoa tem algo a herdar.
--   * `reatribuir_responsabilidades(p_user_id, p_successor_id)` — para quem
--     já saiu (sem papel de equipe ou perfil inativo) e ficou com empresas.
--   * `staff_responsabilidades(p_user_id)` — a prévia do modal.
--   * `responsabilidades_pendentes()` — o aviso em Admin › Carteiras.
--
-- O que é pessoal (gestor(a) da consultoria, pools, especialidades, bloqueios
-- de agenda, Match) continua sendo apagado na exclusão, não herdado. O
-- histórico de reuniões do CORE e da Academia segue ficando sem host.

-- ---------------------------------------------------------------------------
-- Helpers (internos)
-- ---------------------------------------------------------------------------

-- Reuniões futuras (agendadas/confirmadas) em que a pessoa é host.
CREATE OR REPLACE FUNCTION public._reunioes_futuras_de(p_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d)
  SELECT ((SELECT count(*) FROM public.consulting_sessions, hoje
            WHERE consultant_id = p_user_id AND session_date >= hoje.d
              AND status IN ('scheduled', 'confirmed'))
        + (SELECT count(*) FROM core.meetings, hoje
            WHERE consultant_user_id = p_user_id AND session_date >= hoje.d
              AND status IN ('scheduled', 'confirmed'))
        + (SELECT count(*) FROM academia.meetings, hoje
            WHERE consultant_user_id = p_user_id AND session_date >= hoje.d
              AND status IN ('scheduled', 'confirmed')))::integer;
$$;

-- A pessoa responde por alguma empresa, ciclo, matrícula ou tarefa aberta?
CREATE OR REPLACE FUNCTION public._tem_responsabilidades(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.company_team_members WHERE user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM public.consulting_sessions WHERE consultant_id = p_user_id)
      OR EXISTS (SELECT 1 FROM shared.companies WHERE chat_recipient_user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM core.engagements WHERE cs_user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM core.cycles
                  WHERE status = 'active' AND p_user_id IN (consultant_user_id, cs_user_id))
      OR EXISTS (SELECT 1 FROM academia.matriculas WHERE cs_user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM public.company_tasks
                  WHERE assigned_to = p_user_id AND status <> 'completed');
$$;

-- Quem herda precisa ser da equipe, estar ativo(a) e não ser a própria pessoa.
CREATE OR REPLACE FUNCTION public._validar_herdeiro(p_de uuid, p_para uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF p_para IS NULL THEN
    RAISE EXCEPTION 'Escolha quem herda as empresas e responsabilidades.';
  END IF;
  IF p_para = p_de THEN
    RAISE EXCEPTION 'Quem herda precisa ser outra pessoa.';
  END IF;
  IF NOT public.is_internal_staff(p_para)
     OR NOT coalesce((SELECT is_active FROM shared.profiles WHERE id = p_para), true) THEN
    RAISE EXCEPTION 'Quem herda precisa ser da equipe e estar ativo(a).';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Transferência (interna)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._transferir_responsabilidades(p_de uuid, p_para uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_n      integer;
  v_tmp    integer;
  v_resumo jsonb;
BEGIN
  PERFORM public._validar_herdeiro(p_de, p_para);

  v_resumo := jsonb_build_object(
    'herdeiro', (SELECT coalesce(full_name, email) FROM shared.profiles WHERE id = p_para),
    'empresas', (SELECT count(*) FROM (
                   SELECT company_id FROM public.company_team_members WHERE user_id = p_de
                   UNION
                   SELECT company_id FROM public.consulting_sessions WHERE consultant_id = p_de
                 ) e)
  );

  -- Carteira (consultor/CS/comercial/suporte). Onde quem herda já está no
  -- mesmo papel fica a linha dela — principal, se a de quem sai era. O trigger
  -- da tabela tira quem sai do chat da empresa e põe quem herda.
  UPDATE public.company_team_members s
     SET is_primary = true
    FROM public.company_team_members x
   WHERE x.user_id = p_de AND coalesce(x.is_primary, false)
     AND s.user_id = p_para AND s.company_id = x.company_id AND s.role = x.role;
  SELECT count(*) INTO v_n FROM public.company_team_members WHERE user_id = p_de;
  DELETE FROM public.company_team_members x
   WHERE x.user_id = p_de
     AND EXISTS (SELECT 1 FROM public.company_team_members s
                  WHERE s.user_id = p_para AND s.company_id = x.company_id AND s.role = x.role);
  UPDATE public.company_team_members SET user_id = p_para, assigned_at = now()
   WHERE user_id = p_de;
  v_resumo := v_resumo || jsonb_build_object('carteiras', v_n);

  -- Reuniões do Vanguard: a carteira do consultor é derivada delas (mesma
  -- regra da transferência em Admin › Carteiras). Sobra só passado/cancelado:
  -- quem chama barra as futuras antes.
  UPDATE public.consulting_sessions SET consultant_id = p_para WHERE consultant_id = p_de;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('reunioes_vanguard', v_n);

  UPDATE shared.companies SET chat_recipient_user_id = p_para
   WHERE chat_recipient_user_id = p_de;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('chat_empresas', v_n);

  -- CORE: o trigger do engajamento põe quem herda no chat CORE da empresa.
  UPDATE core.engagements SET cs_user_id = p_para WHERE cs_user_id = p_de;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('core_engajamentos', v_n);

  UPDATE core.cycles SET consultant_user_id = p_para
   WHERE consultant_user_id = p_de AND status = 'active';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE core.cycles SET cs_user_id = p_para
   WHERE cs_user_id = p_de AND status = 'active';
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('core_ciclos', v_n + v_tmp);

  UPDATE academia.matriculas SET cs_user_id = p_para WHERE cs_user_id = p_de;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('academia_matriculas', v_n);

  UPDATE public.company_tasks SET assigned_to = p_para
   WHERE assigned_to = p_de AND status <> 'completed';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('tarefas', v_n);

  RETURN v_resumo;
END;
$$;

REVOKE ALL ON FUNCTION public._reunioes_futuras_de(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._tem_responsabilidades(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._validar_herdeiro(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._transferir_responsabilidades(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Exclusão de membro da equipe: agora com quem herda
-- ---------------------------------------------------------------------------
-- Assinatura nova (p_successor_id). A antiga sai para o PostgREST não ficar
-- com duas sobrecargas ambíguas para { p_user_id }.
DROP FUNCTION IF EXISTS public.offboard_staff_user(uuid);

CREATE OR REPLACE FUNCTION public.offboard_staff_user(p_user_id uuid, p_successor_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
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

  -- Reuniões futuras ficam com quem atende: o modal transfere antes
  -- (transfer-agendas, que atualiza o Google).
  v_futuras := public._reunioes_futuras_de(p_user_id);
  IF v_futuras > 0 THEN
    RAISE EXCEPTION 'A pessoa ainda atende % reunião(ões) futura(s). Transfira as agendas futuras antes de excluir.', v_futuras;
  END IF;

  -- Lado "aluno/cliente": raro em conta da equipe; não se resolve sozinho.
  IF EXISTS (SELECT 1 FROM academia.matriculas WHERE user_id = p_user_id)
     OR EXISTS (SELECT 1 FROM academia.meetings WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'A conta tem matrícula de aluno(a) na Academia — remova a matrícula antes.';
  END IF;
  IF EXISTS (SELECT 1 FROM core.engagements WHERE owner_user_id = p_user_id) THEN
    RAISE EXCEPTION 'A conta é dona de um engajamento CORE — troque o(a) dono(a) antes.';
  END IF;

  -- ---- O que é da empresa passa para quem herda ---------------------------
  IF p_successor_id IS NOT NULL THEN
    v_resumo := public._transferir_responsabilidades(p_user_id, p_successor_id);
  ELSIF public._tem_responsabilidades(p_user_id) THEN
    RAISE EXCEPTION 'Escolha quem herda as empresas e responsabilidades antes de excluir.';
  END IF;

  -- ---- O que é pessoal sai ------------------------------------------------

  -- Gestor(a) da consultoria (convidado(a) em toda reunião).
  DELETE FROM shared.consultoria_gestores WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('gestor', v_n > 0);

  DELETE FROM core.engagement_participants WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('core_participacoes', v_n);

  -- Links de agendamento presos a esta pessoa como host.
  DELETE FROM core.booking_tokens WHERE host_user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('links_agendamento', v_n);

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

  UPDATE public.chat_ai_suggestions SET recommended_consultant_id = NULL
   WHERE recommended_consultant_id = p_user_id;

  -- Match: nível de acesso à equipe do Match.
  DELETE FROM match.team WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_resumo := v_resumo || jsonb_build_object('match_equipes', v_n);

  -- ---- Resto sem autor ----------------------------------------------------
  -- Depois da herança sobra só o que não é carteira: tarefas concluídas,
  -- ciclos do CORE encerrados e o histórico de reuniões do CORE/Academia.
  -- (Sem herdeiro, a checagem acima garantiu que não há carteira a perder.)
  UPDATE public.company_tasks SET assigned_to = NULL WHERE assigned_to = p_user_id;
  UPDATE core.cycles SET consultant_user_id = NULL WHERE consultant_user_id = p_user_id;
  UPDATE core.cycles SET cs_user_id = NULL WHERE cs_user_id = p_user_id;
  UPDATE public.consulting_sessions SET consultant_id = NULL WHERE consultant_id = p_user_id;

  UPDATE core.meetings SET consultant_user_id = NULL WHERE consultant_user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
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

COMMENT ON FUNCTION public.offboard_staff_user(uuid, uuid) IS
  'Exclusão de membro da equipe interna: barra (último admin, reuniões futuras, matrícula Academia, dono CORE, responsabilidades sem herdeiro), passa carteiras/reuniões Vanguard/chat/CORE/Academia/tarefas abertas para p_successor_id, apaga o que é pessoal e os papéis. Chamada pela edge function delete-user (scope staff), que em seguida apaga o auth.user.';

REVOKE ALL ON FUNCTION public.offboard_staff_user(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.offboard_staff_user(uuid, uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- Reatribuir o que ficou com quem já saiu (sem papel ou inativo)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reatribuir_responsabilidades(p_user_id uuid, p_successor_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_futuras integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Apenas admin reatribui responsabilidades.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM shared.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Pessoa não encontrada.';
  END IF;
  IF public.is_internal_staff(p_user_id)
     AND coalesce((SELECT is_active FROM shared.profiles WHERE id = p_user_id), true) THEN
    RAISE EXCEPTION 'A pessoa ainda está ativa na equipe. Para tirá-la da equipe, use a exclusão em Hub › Usuários › Equipe.';
  END IF;

  v_futuras := public._reunioes_futuras_de(p_user_id);
  IF v_futuras > 0 THEN
    RAISE EXCEPTION 'A pessoa ainda atende % reunião(ões) futura(s). Transfira as agendas futuras antes.', v_futuras;
  END IF;

  RETURN public._transferir_responsabilidades(p_user_id, p_successor_id);
END;
$$;

COMMENT ON FUNCTION public.reatribuir_responsabilidades(uuid, uuid) IS
  'Admin › Carteiras: passa carteiras, reuniões Vanguard, chat, CORE, Academia e tarefas abertas de quem saiu (sem papel de equipe ou perfil inativo) para p_successor_id. A conta continua existindo.';

REVOKE ALL ON FUNCTION public.reatribuir_responsabilidades(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reatribuir_responsabilidades(uuid, uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Prévia do modal: o que está atrelado à pessoa
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.staff_responsabilidades(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_empresas jsonb;
  v_papel    text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Apenas admin vê as responsabilidades da equipe.';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id,
           'nome', coalesce(c.trading_name, c.name),
           'papeis', coalesce(to_jsonb(ca.papeis), '[]'::jsonb),
           'principal', coalesce(ca.principal, false),
           'reunioes', coalesce(r.n, 0)
         ) ORDER BY coalesce(c.trading_name, c.name)), '[]'::jsonb)
    INTO v_empresas
    FROM (SELECT company_id FROM public.company_team_members WHERE user_id = p_user_id
          UNION
          SELECT company_id FROM public.consulting_sessions WHERE consultant_id = p_user_id) ids
    JOIN shared.companies c ON c.id = ids.company_id
    LEFT JOIN (SELECT company_id,
                      array_agg(DISTINCT role ORDER BY role) AS papeis,
                      bool_or(coalesce(is_primary, false)) AS principal
                 FROM public.company_team_members WHERE user_id = p_user_id
                GROUP BY company_id) ca ON ca.company_id = ids.company_id
    LEFT JOIN (SELECT company_id, count(*) AS n
                 FROM public.consulting_sessions WHERE consultant_id = p_user_id
                GROUP BY company_id) r ON r.company_id = ids.company_id;

  -- Papel que quem herda deve ter: o atual; para quem já perdeu o papel, o
  -- que a carteira dela indica.
  v_papel := CASE
    WHEN EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = p_user_id AND role = 'consultant') THEN 'consultant'
    WHEN EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = p_user_id AND role = 'cs') THEN 'cs'
    WHEN EXISTS (SELECT 1 FROM public.company_team_members WHERE user_id = p_user_id AND role = 'consultant')
      OR EXISTS (SELECT 1 FROM public.consulting_sessions WHERE consultant_id = p_user_id) THEN 'consultant'
    WHEN EXISTS (SELECT 1 FROM public.company_team_members WHERE user_id = p_user_id AND role = 'cs') THEN 'cs'
  END;

  RETURN jsonb_build_object(
    'papel', v_papel,
    'empresas', v_empresas,
    'chat_empresas', (SELECT count(*) FROM shared.companies WHERE chat_recipient_user_id = p_user_id),
    'core_engajamentos', (SELECT count(*) FROM core.engagements WHERE cs_user_id = p_user_id),
    'core_ciclos', (SELECT count(*) FROM core.cycles
                     WHERE status = 'active' AND p_user_id IN (consultant_user_id, cs_user_id)),
    'academia_matriculas', (SELECT count(*) FROM academia.matriculas WHERE cs_user_id = p_user_id),
    'tarefas', (SELECT count(*) FROM public.company_tasks
                 WHERE assigned_to = p_user_id AND status <> 'completed'),
    'reunioes_futuras', public._reunioes_futuras_de(p_user_id),
    'tem_responsabilidades', public._tem_responsabilidades(p_user_id)
  );
END;
$$;

COMMENT ON FUNCTION public.staff_responsabilidades(uuid) IS
  'Prévia do modal de exclusão/reatribuição: empresas (carteira + reuniões Vanguard), chat, CORE, Academia, tarefas abertas e reuniões futuras da pessoa. Só admin.';

REVOKE ALL ON FUNCTION public.staff_responsabilidades(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_responsabilidades(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Aviso em Admin › Carteiras: quem saiu e ainda responde por empresas
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.responsabilidades_pendentes()
RETURNS TABLE (
  user_id uuid,
  nome text,
  email text,
  situacao text,
  empresas integer,
  reunioes_futuras integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
#variable_conflict use_column
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Apenas admin vê as responsabilidades pendentes.';
  END IF;

  RETURN QUERY
  -- Quem aparece como responsável de alguma empresa (tarefa sozinha não é
  -- carteira: cliente também recebe tarefa).
  WITH responsaveis AS (
    SELECT t.user_id AS id FROM public.company_team_members t
    UNION SELECT s.consultant_id FROM public.consulting_sessions s WHERE s.consultant_id IS NOT NULL
    UNION SELECT c.chat_recipient_user_id FROM shared.companies c WHERE c.chat_recipient_user_id IS NOT NULL
    UNION SELECT e.cs_user_id FROM core.engagements e WHERE e.cs_user_id IS NOT NULL
    UNION SELECT y.consultant_user_id FROM core.cycles y WHERE y.status = 'active' AND y.consultant_user_id IS NOT NULL
    UNION SELECT y.cs_user_id FROM core.cycles y WHERE y.status = 'active' AND y.cs_user_id IS NOT NULL
    UNION SELECT m.cs_user_id FROM academia.matriculas m WHERE m.cs_user_id IS NOT NULL
  ),
  saiu AS (
    SELECT p.id, coalesce(p.full_name, p.email) AS nome, p.email,
           CASE WHEN public.is_internal_staff(p.id) THEN 'inativo' ELSE 'sem_acesso' END AS situacao
      FROM responsaveis r
      JOIN shared.profiles p ON p.id = r.id
     WHERE (NOT public.is_internal_staff(p.id) OR NOT coalesce(p.is_active, true))
       AND coalesce(p.email, '') NOT LIKE '%.teste@vanguard.com.br'
       AND coalesce(p.email, '') NOT LIKE '%.test@vanguard.com.br'
  )
  SELECT s.id, s.nome, s.email, s.situacao,
         (SELECT count(*)::integer FROM (
            SELECT t.company_id FROM public.company_team_members t WHERE t.user_id = s.id
            UNION
            SELECT cs.company_id FROM public.consulting_sessions cs WHERE cs.consultant_id = s.id) e),
         public._reunioes_futuras_de(s.id)
    FROM saiu s
   ORDER BY 5 DESC, 2;
END;
$$;

COMMENT ON FUNCTION public.responsabilidades_pendentes() IS
  'Quem não é mais da equipe (sem papel) ou está inativo e ainda responde por empresas, ciclos, matrículas ou tarefas. Só admin.';

REVOKE ALL ON FUNCTION public.responsabilidades_pendentes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.responsabilidades_pendentes() TO authenticated, service_role;
