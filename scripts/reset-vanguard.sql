-- ============================================================================
-- Vanguard — devolve UM cliente ao estado "zero km", mantendo o acesso
-- ============================================================================
-- Generaliza a migration 20260923140000_vanguard_resetar_cliente_bernard_barros,
-- que fez isso para um cliente específico. Aqui o alvo é parâmetro, e o PASSO 1
-- mostra o que será apagado ANTES de apagar.
--
-- Depois do reset o cliente entra no portal, vê as Boas-Vindas e o Insight 360°
-- em branco, e refaz a jornada. `journey_status` volta para 'client_approved_cs'.
--
-- ⚠️ IRREVERSÍVEL, e não há tabela de arquivo para a maior parte disto. Rode o
--    PASSO 1 e leia os números antes do PASSO 2.
--
-- ── ANTES DE USAR ESTE SCRIPT, CONSIDERE O CAMINHO MAIS BARATO ──────────────
--   • Só o Insight 360° de uma sessão  → Hub › Carteira › cliente › "Resetar
--     diagnóstico" (useResetDiagnostic), ou Consultor › Respostas.
--   • Só uma aula/trilha               → Hub › Atividades › Trilhas › "Resetar",
--     que chama vanguard.admin_reset_trilhas e ARQUIVA as respostas em
--     vanguard.trilhas_responses_archive antes de apagar.
--   Este script é para "voltar tudo ao zero", que a interface não faz.
--
-- ── COMO RODAR ──────────────────────────────────────────────────────────────
--   Stack local:
--     docker exec -i $(docker ps --format '{{.Names}}' | grep supabase_db) \
--       psql -U postgres -d postgres -f - < scripts/reset-vanguard.sql
--
--   Preview branch / produção: cole UMA SEÇÃO POR VEZ no SQL editor do Supabase
--   (Dashboard › SQL Editor). Em produção, rode o PASSO 1, confira, e só então
--   o PASSO 2 — com `v_confirmar := true`.
--
--   Os dois valores de identidade ('PREENCHER') aparecem nas DUAS seções.
--
-- ── O QUE FICA, DE PROPÓSITO ────────────────────────────────────────────────
--   • Login (auth.users), shared.profiles e o NOME da empresa.
--   • O ACESSO: shared.company_entitlements, a pertença em
--     shared.users_companies, o papel `client` e `companies.is_active`.
--     `is_active` NÃO pode ser tocado aqui: a trigger
--     trg_sync_vanguard_access_with_company revogaria o entitlement.
--   • public.company_team_members (carteira do CS/consultor) — vínculo de staff.
--   • shared.payment_orders e public.client_invites — registro financeiro e
--     histórico do CS, não são dado de jornada.
--   • O catálogo do Vanguard (templates, blocos, perguntas, trilhas, monitorias,
--     perguntas de NPS): é global.
--
-- ── FORA DO ALCANCE DO SQL (precisa de mão no Dashboard) ────────────────────
--   • Storage: buckets `diagnostic-materials` e `images`, pasta = id da empresa.
--   • Eventos já criados no Google Agenda para as reuniões apagadas.
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- PASSO 1 — PRÉVIA (read-only). Confira a identidade e os números.
-- ════════════════════════════════════════════════════════════════════════════
WITH alvo AS (
  SELECT
    (SELECT p.id FROM shared.profiles p
      WHERE lower(p.email) = lower('PREENCHER@email.com')) AS usuario,
    'PREENCHER-UUID-DA-EMPRESA'::uuid                      AS empresa
),
ses AS (SELECT s.id FROM vanguard.diagnostic_sessions s, alvo a WHERE s.company_id = a.empresa),
con AS (SELECT c.id FROM public.consulting_sessions  c, alvo a WHERE c.company_id = a.empresa),
msg AS (SELECT m.id FROM public.chat_messages        m, alvo a WHERE m.company_id = a.empresa)
SELECT * FROM (
  -- Identidade primeiro: se qualquer uma destas linhas vier vazia ou errada,
  -- PARE. O PASSO 2 aborta sozinho nesse caso, mas é melhor ver aqui.
  SELECT 0 AS ord, 'ALVO · usuário'  AS item,
         (SELECT coalesce(p.full_name, '(sem nome)') || ' <' || p.email || '>'
            FROM shared.profiles p, alvo a WHERE p.id = a.usuario) AS valor
  UNION ALL SELECT 0, 'ALVO · empresa',
         (SELECT c.name || ' · ' || c.journey_status FROM shared.companies c, alvo a WHERE c.id = a.empresa)
  UNION ALL SELECT 0, 'ALVO · é membro da empresa?',
         (SELECT CASE WHEN EXISTS (SELECT 1 FROM shared.users_companies uc, alvo a
                                    WHERE uc.user_id = a.usuario AND uc.company_id = a.empresa)
                 THEN 'sim' ELSE 'NÃO — o PASSO 2 vai abortar' END)
  UNION ALL SELECT 0, 'ALVO · entitlement do Vanguard (preservado)',
         (SELECT coalesce(string_agg(e.status, ', '), '(nenhum)')
            FROM shared.company_entitlements e, alvo a
           WHERE e.company_id = a.empresa AND e.product = 'vanguard')
  UNION ALL SELECT 0, 'ALVO · outros membros da empresa',
         (SELECT count(*)::text FROM shared.users_companies uc, alvo a
           WHERE uc.company_id = a.empresa AND uc.user_id <> a.usuario)

  -- Por EMPRESA
  UNION ALL SELECT 1, 'vanguard.diagnostic_sessions',     (SELECT count(*)::text FROM ses)
  UNION ALL SELECT 1, 'vanguard.diagnostic_answers',      (SELECT count(*)::text FROM vanguard.diagnostic_answers      WHERE session_id IN (SELECT id FROM ses))
  UNION ALL SELECT 1, 'vanguard.diagnostic_block_scores', (SELECT count(*)::text FROM vanguard.diagnostic_block_scores WHERE session_id IN (SELECT id FROM ses))
  UNION ALL SELECT 1, 'public.consulting_sessions',       (SELECT count(*)::text FROM con)
  UNION ALL SELECT 1, 'vanguard.report_diffs',            (SELECT count(*)::text FROM vanguard.report_diffs            r, alvo a WHERE r.company_id = a.empresa OR r.session_id IN (SELECT id FROM con))
  UNION ALL SELECT 1, 'vanguard.kr_evidence_review',      (SELECT count(*)::text FROM vanguard.kr_evidence_review      k, alvo a WHERE k.company_id = a.empresa)
  UNION ALL SELECT 1, 'vanguard.kr_evidence_feedback',    (SELECT count(*)::text FROM vanguard.kr_evidence_feedback    k, alvo a WHERE k.company_id = a.empresa)
  UNION ALL SELECT 1, 'vanguard.kr_evidence_rejections',  (SELECT count(*)::text FROM vanguard.kr_evidence_rejections  k, alvo a WHERE k.company_id = a.empresa)
  UNION ALL SELECT 1, 'vanguard.nps_surveys',             (SELECT count(*)::text FROM vanguard.nps_surveys             n, alvo a WHERE n.company_id = a.empresa OR n.user_id = a.usuario)
  UNION ALL SELECT 1, 'vanguard.brand_audit_sessions',    (SELECT count(*)::text FROM vanguard.brand_audit_sessions    b, alvo a WHERE b.company_id = a.empresa OR b.user_id = a.usuario)
  UNION ALL SELECT 1, 'vanguard.health_score_events',     (SELECT count(*)::text FROM vanguard.health_score_events     h, alvo a WHERE h.company_id = a.empresa)
  UNION ALL SELECT 1, 'vanguard.company_data',            (SELECT count(*)::text FROM vanguard.company_data            d, alvo a WHERE d.company_id = a.empresa)
  UNION ALL SELECT 1, 'public.chat_messages',             (SELECT count(*)::text FROM msg)
  UNION ALL SELECT 1, 'public.chat_participants',         (SELECT count(*)::text FROM public.chat_participants  p, alvo a WHERE p.company_id = a.empresa)
  UNION ALL SELECT 1, 'public.chat_ai_suggestions',       (SELECT count(*)::text FROM public.chat_ai_suggestions s, alvo a WHERE s.company_id = a.empresa OR s.trigger_message_id IN (SELECT id FROM msg))
  UNION ALL SELECT 1, 'public.company_tasks',             (SELECT count(*)::text FROM public.company_tasks      t, alvo a WHERE t.company_id = a.empresa)
  UNION ALL SELECT 1, 'public.company_notes',             (SELECT count(*)::text FROM public.company_notes      n, alvo a WHERE n.company_id = a.empresa)
  UNION ALL SELECT 1, 'public.company_contacts',          (SELECT count(*)::text FROM public.company_contacts   c, alvo a WHERE c.company_id = a.empresa)
  UNION ALL SELECT 1, 'public.company_timeline_events',   (SELECT count(*)::text FROM public.company_timeline_events e, alvo a WHERE e.company_id = a.empresa)

  -- Por USUÁRIO (o alvo). Ver a nota sobre v_todos_membros no PASSO 2.
  UNION ALL SELECT 2, 'vanguard.user_onboarding (empresa toda)', (SELECT count(*)::text FROM vanguard.user_onboarding o, alvo a WHERE o.user_id IN (SELECT uc.user_id FROM shared.users_companies uc WHERE uc.company_id = a.empresa))
  UNION ALL SELECT 2, 'vanguard.trilhas_responses',          (SELECT count(*)::text FROM vanguard.trilhas_responses          t, alvo a WHERE t.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.trilhas_responses_archive',  (SELECT count(*)::text FROM vanguard.trilhas_responses_archive  t, alvo a WHERE t.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.trilha_aula_completions',    (SELECT count(*)::text FROM vanguard.trilha_aula_completions    t, alvo a WHERE t.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.trilha_aula_video_progress', (SELECT count(*)::text FROM vanguard.trilha_aula_video_progress t, alvo a WHERE t.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.trilha_aula_likes',          (SELECT count(*)::text FROM vanguard.trilha_aula_likes          t, alvo a WHERE t.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.trilha_aula_ratings',        (SELECT count(*)::text FROM vanguard.trilha_aula_ratings        t, alvo a WHERE t.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.trilha_aula_comments',       (SELECT count(*)::text FROM vanguard.trilha_aula_comments       t, alvo a WHERE t.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.monitoria_presencas',        (SELECT count(*)::text FROM vanguard.monitoria_presencas        m, alvo a WHERE m.user_id = a.usuario)
  UNION ALL SELECT 2, 'vanguard.cs_notification_state',      (SELECT count(*)::text FROM vanguard.cs_notification_state      c, alvo a WHERE c.user_id = a.usuario)
) x
ORDER BY ord, item;


-- ════════════════════════════════════════════════════════════════════════════
-- PASSO 2 — O RESET. Irreversível.
-- Preencha os dois valores, ponha v_confirmar := true e rode.
-- ════════════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  -- ── PREENCHER ─────────────────────────────────────────────────────────────
  v_email    constant text    := 'PREENCHER@email.com';
  v_empresa  constant text    := 'PREENCHER-UUID-DA-EMPRESA';
  -- Trava: enquanto for false o bloco aborta sem apagar nada. É proposital —
  -- um copy/paste sem ler o PASSO 1 não pode zerar um cliente.
  v_confirmar     constant boolean := false;
  -- Trilhas, monitorias e notificações são POR USUÁRIO. Por padrão só o alvo é
  -- zerado; o progresso de um sócio que ninguém citou não é estrago colateral a
  -- ser assumido. true = zera todos os membros da empresa.
  v_todos_membros constant boolean := false;
  -- ──────────────────────────────────────────────────────────────────────────

  v_user      uuid;
  v_company   uuid;
  v_nome      text;
  v_emp_nome  text;
  v_membros   uuid[];
  v_alvos     uuid[];   -- de quem o dado por-usuário será apagado
  v_sessoes   uuid[];
  v_consultas uuid[];
  v_msgs      uuid[];
  v_n         int;
  v_tab       record;
  v_resto     bigint;
BEGIN
  IF NOT v_confirmar THEN
    RAISE EXCEPTION 'Reset Vanguard: ENSAIO. Rode o PASSO 1, confira os números e ponha v_confirmar := true. Nada foi apagado.';
  END IF;

  -- ── 1) Resolver e travar a identidade ─────────────────────────────────────
  SELECT p.id, p.full_name INTO v_user, v_nome
    FROM shared.profiles p WHERE lower(p.email) = lower(v_email);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reset Vanguard ABORTADO: nenhum perfil com o e-mail %. Nada foi apagado.', v_email;
  END IF;

  SELECT c.id, c.name INTO v_company, v_emp_nome
    FROM shared.companies c WHERE c.id = v_empresa::uuid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reset Vanguard ABORTADO: a empresa % não existe. Nada foi apagado.', v_empresa;
  END IF;

  -- Protege contra o par (usuário, empresa) certo individualmente e trocado
  -- entre si — o erro mais fácil de cometer com dois uuids na mão.
  IF NOT EXISTS (SELECT 1 FROM shared.users_companies uc
                  WHERE uc.user_id = v_user AND uc.company_id = v_company) THEN
    RAISE EXCEPTION 'Reset Vanguard ABORTADO: % <%> não pertence à empresa % ("%"). Nada foi apagado.',
      coalesce(v_nome, '(sem nome)'), v_email, v_company, v_emp_nome;
  END IF;

  RAISE NOTICE 'Reset Vanguard: % <%> · empresa "%" (%)', coalesce(v_nome, '(sem nome)'), v_email, v_emp_nome, v_company;

  -- ── 2) Coletar os pais antes de apagá-los ─────────────────────────────────
  SELECT coalesce(array_agg(uc.user_id), '{}') INTO v_membros
    FROM shared.users_companies uc WHERE uc.company_id = v_company;
  SELECT coalesce(array_agg(s.id), '{}') INTO v_sessoes
    FROM vanguard.diagnostic_sessions s WHERE s.company_id = v_company;
  SELECT coalesce(array_agg(c.id), '{}') INTO v_consultas
    FROM public.consulting_sessions c WHERE c.company_id = v_company;
  SELECT coalesce(array_agg(m.id), '{}') INTO v_msgs
    FROM public.chat_messages m WHERE m.company_id = v_company;

  v_alvos := CASE WHEN v_todos_membros THEN v_membros ELSE ARRAY[v_user] END;

  -- ── 3) Insight 360° (netos primeiro) ──────────────────────────────────────
  DELETE FROM vanguard.diagnostic_answers      WHERE session_id = ANY (v_sessoes);
  DELETE FROM vanguard.diagnostic_block_scores WHERE session_id = ANY (v_sessoes);

  -- ── 4) NPS ────────────────────────────────────────────────────────────────
  -- ANTES das sessões: as FKs para diagnostic_sessions e consulting_sessions
  -- são SET NULL, então as linhas sobreviveriam órfãs ao DELETE das sessões.
  DELETE FROM vanguard.nps_surveys
   WHERE company_id = v_company
      OR user_id = ANY (v_alvos)
      OR diagnostic_session_id = ANY (v_sessoes)
      OR consulting_session_id = ANY (v_consultas);

  -- ── 5) Planejamento / KRs ─────────────────────────────────────────────────
  DELETE FROM vanguard.kr_evidence_rejections
   WHERE company_id = v_company
      OR review_id IN (SELECT id FROM vanguard.kr_evidence_review WHERE company_id = v_company);
  DELETE FROM vanguard.kr_evidence_feedback WHERE company_id = v_company;
  DELETE FROM vanguard.kr_evidence_review   WHERE company_id = v_company;

  -- ── 6) Devolutiva / reuniões e seus relatórios ────────────────────────────
  DELETE FROM vanguard.report_diffs
   WHERE company_id = v_company OR session_id = ANY (v_consultas);
  DELETE FROM public.consulting_sessions WHERE company_id = v_company;

  -- ── 7) Sessões do diagnóstico e auditoria de marca ────────────────────────
  DELETE FROM vanguard.diagnostic_sessions  WHERE company_id = v_company;
  DELETE FROM vanguard.brand_audit_sessions WHERE company_id = v_company OR user_id = ANY (v_alvos);

  -- ── 8) Health score ───────────────────────────────────────────────────────
  DELETE FROM vanguard.health_score_events WHERE company_id = v_company;

  -- ── 9) Chat da empresa ────────────────────────────────────────────────────
  -- As sugestões saem ANTES das mensagens: as FKs delas (company_id e
  -- trigger_message_id) são NO ACTION, não CASCADE — o DELETE estoura se inverter.
  DELETE FROM public.chat_ai_suggestions
   WHERE company_id = v_company OR trigger_message_id = ANY (v_msgs);
  DELETE FROM public.chat_message_reads WHERE message_id = ANY (v_msgs);
  DELETE FROM public.chat_messages      WHERE company_id = v_company;
  DELETE FROM public.chat_participants  WHERE company_id = v_company;
  DELETE FROM public.chat_message_reads WHERE user_id = ANY (v_alvos);

  -- ── 10) Tarefas, notas e contatos da empresa ──────────────────────────────
  DELETE FROM public.company_tasks    WHERE company_id = v_company;
  DELETE FROM public.company_notes    WHERE company_id = v_company;
  DELETE FROM public.company_contacts WHERE company_id = v_company;

  -- ── 11) Boas-vindas: SEMPRE a empresa inteira ─────────────────────────────
  -- is_my_company_onboarding_complete() dá true se QUALQUER membro concluiu.
  -- Apagar só a linha do alvo deixaria a empresa marcada como "onboarding
  -- concluído" e o portal pularia as Boas-Vindas — o oposto de "zero km".
  DELETE FROM vanguard.user_onboarding WHERE user_id = ANY (v_membros);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'Reset Vanguard: % linha(s) de onboarding apagada(s) (marco da EMPRESA).', v_n;

  -- ── 12) Trilhas, monitorias e notificações (por usuário) ──────────────────
  DELETE FROM vanguard.trilha_aula_completions    WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.trilha_aula_video_progress WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.trilha_aula_likes          WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.trilha_aula_ratings        WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.trilha_aula_comments       WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.trilhas_responses          WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.trilhas_responses_archive  WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.monitoria_presencas        WHERE user_id = ANY (v_alvos);
  DELETE FROM vanguard.cs_notification_state      WHERE user_id = ANY (v_alvos);

  -- ── 13) Cadastro preenchido pelo cliente ──────────────────────────────────
  DELETE FROM vanguard.company_data WHERE company_id = v_company;

  -- `name`, `source`, `notes`, `chat_recipient_user_id` e `is_active` ficam.
  -- `is_active` em especial NÃO pode ser mexido: trg_sync_vanguard_access_with_company
  -- revogaria o entitlement do Vanguard, que é o que queremos preservar.
  UPDATE shared.companies SET
    journey_status           = 'client_approved_cs',
    trading_name             = NULL,
    cnpj                     = NULL,
    segment                  = NULL,
    number_employees         = NULL,
    website                  = NULL,
    logo_url                 = NULL,
    instagram_handle         = NULL,
    linkedin_handle          = NULL,
    tiktok_handle            = NULL,
    years_in_business        = NULL,
    business_units           = NULL,
    has_partners             = NULL,
    services_description     = NULL,
    current_monthly_revenue  = NULL,
    projected_annual_revenue = NULL,
    average_ticket           = NULL,
    health_score             = NULL,
    updated_at               = now()
  WHERE id = v_company;

  -- ── 14) Timeline POR ÚLTIMO ───────────────────────────────────────────────
  -- O UPDATE acima acabou de gravar um evento 'journey_status_change' via
  -- trg_log_journey_status_change; apagar antes deixaria esse evento para trás.
  DELETE FROM public.company_timeline_events WHERE company_id = v_company;

  RAISE NOTICE 'Reset Vanguard: "%" voltou para client_approved_cs. Falta apagar À MÃO a pasta % nos buckets diagnostic-materials e images, e cancelar os eventos no Google Agenda.',
    v_emp_nome, v_company;

  -- ── 15) Conferência: o que escapou da lista acima ─────────────────────────
  -- Pega tabela criada DEPOIS deste script. Sem isto, um dado remanescente
  -- passaria silencioso e o cliente não ficaria realmente "zero km".
  FOR v_tab IN
    SELECT c.table_schema AS sch, c.table_name AS tbl
      FROM information_schema.columns c
     WHERE c.table_schema IN ('vanguard', 'public')
       AND c.column_name = 'company_id'
       AND c.table_name NOT IN ('company_team_members')  -- carteira do staff, mantida
       AND EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = c.table_schema AND t.table_name = c.table_name
                      AND t.table_type = 'BASE TABLE')
     ORDER BY 1, 2
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE company_id = $1', v_tab.sch, v_tab.tbl)
       INTO v_resto USING v_company;
    IF v_resto > 0 THEN
      RAISE WARNING 'Reset Vanguard: %.% ainda tem % linha(s) da empresa — fora da lista de limpeza, conferir à mão.',
        v_tab.sch, v_tab.tbl, v_resto;
    END IF;
  END LOOP;

  FOR v_tab IN
    SELECT c.table_schema AS sch, c.table_name AS tbl
      FROM information_schema.columns c
     WHERE c.table_schema = 'vanguard'
       AND c.column_name = 'user_id'
       AND EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = c.table_schema AND t.table_name = c.table_name
                      AND t.table_type = 'BASE TABLE')
     ORDER BY 1, 2
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE user_id = ANY($1)', v_tab.sch, v_tab.tbl)
       INTO v_resto USING v_alvos;
    IF v_resto > 0 THEN
      RAISE WARNING 'Reset Vanguard: sobraram % linha(s) em %.% para o(s) usuário(s) alvo — conferir à mão.',
        v_resto, v_tab.sch, v_tab.tbl;
    END IF;
  END LOOP;

  -- ── 16) O que ficou de pé de propósito ────────────────────────────────────
  SELECT count(*) INTO v_resto FROM shared.company_entitlements
   WHERE company_id = v_company AND product = 'vanguard' AND status IN ('active', 'trialing');
  IF v_resto = 0 THEN
    RAISE WARNING 'Reset Vanguard: a empresa ficou SEM entitlement ativo do Vanguard — libere em /hub › Cadastros › Liberar.';
  ELSE
    RAISE NOTICE 'Reset Vanguard: entitlement do Vanguard preservado (% ativo(s)).', v_resto;
  END IF;

  IF NOT v_todos_membros THEN
    SELECT count(*) INTO v_resto FROM unnest(v_membros) m WHERE m <> v_user;
    IF v_resto > 0 THEN
      RAISE NOTICE 'Reset Vanguard: a empresa tem outro(s) % membro(s). O onboarding deles foi apagado (marco da empresa), mas trilhas/monitorias/NPS individuais NÃO — use v_todos_membros := true se a equipe quiser zerar também.', v_resto;
    END IF;
  END IF;
END $$;
