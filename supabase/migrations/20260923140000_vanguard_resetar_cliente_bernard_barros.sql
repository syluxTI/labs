-- Vanguard — devolve o cliente BERNARD BARROS (MB Paisagismo) ao estado de
-- CLIENTE NOVO, "zero km", mantendo o acesso ao Vanguard. Pedido da equipe
-- (2026-09-23).
--
-- ATENÇÃO: é uma migration de DADOS e é IRREVERSÍVEL. Ao mergear na `main` a
-- integração do Supabase roda isto em PRODUÇÃO automaticamente.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- ESTADO ATUAL (2026-09-29): NO-OP. Foi mergeada com os sentinelas 'PREENCHER'
-- ainda em branco e, na versão original, abortava o deploy em qualquer banco que
-- TIVESSE o Bernard (produção) — o que travou a fila inteira de migrations por 6
-- dias e segurou o fix de RLS do Insight 360° (20260928120000). A trava virou
-- RAISE WARNING + RETURN: avisa alto no log, mas não bloqueia mais o deploy.
--
-- O RESET NÃO FOI EXECUTADO. Para executá-lo de fato, NÃO reedite este arquivo
-- (ele já consta no histórico de migrations aplicadas): crie uma migration NOVA,
-- cópia desta, com `v_email` e `v_empresa` preenchidos.
-- ─────────────────────────────────────────────────────────────────────────────
--
-- ESTADO FINAL: ele mantém login, perfil, empresa (só o NOME), pertença e o
-- entitlement do Vanguard. `journey_status` volta para 'client_approved_cs'
-- ("Cadastro — Aprovado"), que é onde um cliente recém-liberado começa: entra
-- no portal, vê as Boas-Vindas e o Insight 360° em branco, e refaz a jornada
-- do zero.
--
-- O QUE SAI:
--   • Boas-vindas/onboarding (vanguard.user_onboarding).
--   • Insight 360°: sessões, respostas, notas por bloco e os status dos
--     materiais (que moram em `diagnostic_sessions.metadata`).
--   • Devolutiva e reuniões de KR (public.consulting_sessions) — com atas,
--     transcrições, relatórios de IA, `planning_progress` e os diffs de
--     revisão (vanguard.report_diffs).
--   • Planejamento/KRs: evidências enviadas, feedbacks e rejeições
--     (vanguard.kr_evidence_review / _feedback / _rejections).
--   • Trilhas: aulas concluídas, progresso de vídeo, likes, notas, comentários
--     e respostas dos formulários (+ o arquivo de resets anteriores).
--   • Monitorias (presenças), NPS, auditoria de marca, health score e o
--     histórico de eventos que o alimenta.
--   • Chat da empresa: mensagens, leituras, participantes e as sugestões de IA.
--   • Timeline, tarefas, notas e contatos da empresa.
--   • Cadastro da empresa preenchido pelo cliente: CNPJ, nome fantasia,
--     segmento, nº de funcionários, site e redes, tempo de casa, unidades,
--     sócios, descrição dos serviços, faturamento atual/projetado, ticket
--     médio, logo — e as dores/expectativas + carimbos da jornada em
--     vanguard.company_data.
--
-- O QUE FICA, de propósito:
--   • Login (auth.users), `shared.profiles` e o NOME da empresa.
--   • O ACESSO ao Vanguard: `shared.company_entitlements`, a pertença em
--     `shared.users_companies`/`shared.company_products`, o papel `client` em
--     `shared.user_roles_v2` e `companies.is_active`. Nada aqui encosta em
--     `is_active`, justamente porque `trg_sync_vanguard_access_with_company`
--     revogaria o entitlement se ele mudasse.
--   • `companies.name`, `source`, `notes` e `chat_recipient_user_id`.
--     `notes` é campo de anotação do CS e `source` é origem do lead: são
--     registro interno, não "inputação de dados" do cliente. `name` e
--     `chat_recipient_user_id` são identidade/roteamento.
--   • `public.company_team_members` — a carteira (CS/consultor designado). É
--     vínculo de STAFF, e um cliente recém-aprovado já tem CS atribuído.
--   • `shared.payment_orders` e `public.client_invites`: registro financeiro e
--     histórico de convite do CS. Não são dado de jornada.
--   • O CATÁLOGO do Vanguard (templates, blocos e perguntas do diagnóstico,
--     módulos/aulas/materiais de trilha, monitorias, perguntas de NPS): é
--     global, não é dado de cliente.
--   • Se ele constar como STAFF em registros de OUTROS clientes, nada é
--     tocado. O bloco final lista no log o que sobrou nesse formato.
--
-- DECISÕES DE ESCOPO QUE MERECEM LEITURA:
--
--   1. `vanguard.user_onboarding` sai para TODOS os membros da MB Paisagismo,
--      não só para o Bernard. O onboarding é marco da EMPRESA, não do usuário:
--      `is_my_company_onboarding_complete()` dá `true` se QUALQUER membro tiver
--      concluído. Apagar só a linha dele deixaria a empresa marcada como
--      "onboarding concluído" e o portal pularia as Boas-Vindas — o oposto de
--      "zero km".
--
--   2. O resto do que é por usuário (trilhas, monitorias, leituras de chat)
--      sai só para o Bernard. Apagar o progresso de trilha de um sócio que não
--      foi citado no pedido seria estrago colateral. O NOTICE final lista os
--      outros membros com dado remanescente, para a equipe decidir.
--
--   3. A ORDEM importa em dois pontos:
--      • `public.chat_ai_suggestions` tem FK NO ACTION para `chat_messages`
--        (e para `companies`), então sai ANTES das mensagens — senão o DELETE
--        estoura com erro de FK.
--      • `public.company_timeline_events` sai POR ÚLTIMO, depois do UPDATE em
--        `shared.companies`: `trg_log_journey_status_change` grava um evento
--        de timeline na própria troca de `journey_status`, e apagar antes
--        deixaria esse evento para trás.
--
-- FORA DO ALCANCE DO SQL (precisa de mão no Dashboard):
--   • Storage, bucket `diagnostic-materials`, pasta = id da empresa: materiais
--     do Insight 360°, evidências de KR e anexos de planejamento. O Supabase
--     bloqueia DELETE direto em storage.objects; o id sai no NOTICE abaixo.
--   • Storage, bucket `images`: a logo da empresa, se tiver sido enviada.
--   • Eventos já criados no Google Agenda para as reuniões apagadas.
--   • `public.event_consultation_bookings` (agendamento de consultoria em
--     evento, chaveado por e-mail) e `public.turing_participants`: são de
--     OUTROS produtos, fora do escopo "Vanguard" do pedido. Saem no NOTICE.
--
-- Chaveado pelo e-mail do usuário e pelo UUID da empresa, com trava de
-- identidade nos dois. No banco local nada disso existe e o bloco não faz nada.

DO $$
DECLARE
  -- ── PREENCHER ANTES DE MERGEAR ────────────────────────────────────────────
  v_email   constant text := 'PREENCHER';  -- e-mail do Bernard em shared.profiles
  v_empresa constant text := 'PREENCHER';  -- UUID da empresa MB Paisagismo
  -- ──────────────────────────────────────────────────────────────────────────

  v_user       uuid;
  v_company    uuid;
  v_nome       text;
  v_emp_nome   text;
  v_membros    uuid[];
  v_sessoes    uuid[];
  v_consultas  uuid[];
  v_msgs       uuid[];
  v_n          int;
  v_tab        record;
  v_resto      bigint;
BEGIN
  -- Sentinela: a migration não roda com os marcadores em branco — vira no-op.
  --
  -- HISTÓRICO (2026-09-29): este bloco abortava o deploy com RAISE EXCEPTION
  -- quando encontrava um "Bernard Barros" no banco com os marcadores vazios.
  -- A intenção era boa — deploy vermelho e visível em vez de apagar a pessoa
  -- errada — mas o arquivo foi mergeado em `main` AINDA com 'PREENCHER'. Em
  -- produção o Bernard existe, então a exceção disparou, o `db push` da
  -- integração abortou, e TODA a fila de migrations parou atrás dela por 6
  -- dias. O dano colateral foi grande: a 20260928120000 (RLS que libera o
  -- segundo usuário da empresa a gravar no Insight 360°) ficou presa, e os
  -- clientes seguiram tomando 403 em cada resposta.
  --
  -- Lição: uma trava de segurança de uma migration de DADOS não pode ser um
  -- bloqueio de DEPLOY. Ela protege um cliente e derruba todos os outros. O
  -- no-op abaixo é ruidoso (RAISE WARNING aparece no log do deploy) mas não
  -- bloqueia nada — e o reset do Bernard, quando a equipe confirmar que ainda
  -- quer, volta como migration NOVA já com e-mail e UUID preenchidos.
  IF v_email = 'PREENCHER' OR v_empresa = 'PREENCHER' THEN
    IF EXISTS (SELECT 1 FROM shared.profiles p
                WHERE lower(coalesce(p.full_name, '')) LIKE '%bernard%'
                  AND lower(coalesce(p.full_name, '')) LIKE '%barros%') THEN
      RAISE WARNING
        'Reset Vanguard NAO EXECUTADO: a migration 20260923140000 chegou a um banco '
        'que TEM o Bernard Barros, mas com os marcadores de identidade em branco. '
        'Nada foi apagado e o deploy segue. Para executar o reset de fato, crie uma '
        'migration NOVA com v_email e v_empresa preenchidos.';
      RETURN;
    END IF;

    RAISE NOTICE 'Reset Vanguard: marcadores em branco e nenhum "Bernard Barros" neste banco (stack local) — nada a fazer.';
    RETURN;
  END IF;

  -- ── 1) Resolver e travar a identidade ───────────────────────────────────
  SELECT p.id, p.full_name INTO v_user, v_nome
    FROM shared.profiles p WHERE lower(p.email) = lower(v_email);

  IF NOT FOUND THEN
    RAISE NOTICE 'Reset Vanguard: nenhum perfil com e-mail % neste banco — nada a fazer.', v_email;
    RETURN;
  END IF;

  SELECT c.id, c.name INTO v_company, v_emp_nome
    FROM shared.companies c WHERE c.id = v_empresa::uuid;

  IF NOT FOUND THEN
    RAISE NOTICE 'Reset Vanguard: empresa % não existe neste banco — nada a fazer.', v_empresa;
    RETURN;
  END IF;

  -- Trava de identidade. A migration apaga dados de forma irreversível a partir
  -- de constantes escritas à mão; se um dia apontarem para outra pessoa ou
  -- outra empresa, o certo é ABORTAR o deploy e não apagar nada.
  IF NOT (lower(coalesce(v_nome, '')) LIKE '%bernard%'
          AND lower(coalesce(v_nome, '')) LIKE '%barros%') THEN
    RAISE EXCEPTION 'Reset Vanguard ABORTADO: % é "%", que não é o cliente alvo (BERNARD BARROS). Nada foi apagado.',
      v_email, coalesce(v_nome, '(sem nome)');
  END IF;

  IF lower(coalesce(v_emp_nome, '')) NOT LIKE '%paisagismo%' THEN
    RAISE EXCEPTION 'Reset Vanguard ABORTADO: a empresa % é "%", que não é a empresa alvo (MB Paisagismo). Nada foi apagado.',
      v_company, coalesce(v_emp_nome, '(sem nome)');
  END IF;

  -- Ele precisa pertencer à empresa: protege contra o par (usuário, empresa)
  -- certo individualmente mas trocado entre si.
  IF NOT EXISTS (SELECT 1 FROM shared.users_companies uc
                  WHERE uc.user_id = v_user AND uc.company_id = v_company) THEN
    RAISE EXCEPTION 'Reset Vanguard ABORTADO: % <%> não pertence à empresa % ("%"). Nada foi apagado.',
      v_nome, v_email, v_company, v_emp_nome;
  END IF;

  RAISE NOTICE 'Reset Vanguard: % <%>, empresa "%" (%) — apagar também a pasta % nos buckets diagnostic-materials e images.',
    v_nome, v_email, v_emp_nome, v_company, v_company;

  -- ── 2) Coletar os pais antes de apagá-los ───────────────────────────────
  SELECT array_agg(uc.user_id) INTO v_membros
    FROM shared.users_companies uc WHERE uc.company_id = v_company;

  SELECT array_agg(s.id) INTO v_sessoes
    FROM vanguard.diagnostic_sessions s WHERE s.company_id = v_company;

  SELECT array_agg(cs.id) INTO v_consultas
    FROM public.consulting_sessions cs WHERE cs.company_id = v_company;

  SELECT array_agg(m.id) INTO v_msgs
    FROM public.chat_messages m WHERE m.company_id = v_company;

  v_membros   := COALESCE(v_membros,   '{}');
  v_sessoes   := COALESCE(v_sessoes,   '{}');
  v_consultas := COALESCE(v_consultas, '{}');
  v_msgs      := COALESCE(v_msgs,      '{}');

  -- ── 3) Insight 360° ─────────────────────────────────────────────────────
  -- Netos primeiro. O CASCADE da FK já faria isto ao apagar a sessão; vai
  -- explícito para não depender de lembrar da FK.
  DELETE FROM vanguard.diagnostic_answers     WHERE session_id = ANY (v_sessoes);
  DELETE FROM vanguard.diagnostic_block_scores WHERE session_id = ANY (v_sessoes);

  -- ── 4) NPS ──────────────────────────────────────────────────────────────
  -- Antes das sessões: as FKs para diagnostic_sessions e consulting_sessions
  -- são SET NULL, então sobreviveriam órfãs a um DELETE das sessões.
  DELETE FROM vanguard.nps_surveys
   WHERE company_id = v_company
      OR user_id = v_user
      OR diagnostic_session_id = ANY (v_sessoes)
      OR consulting_session_id = ANY (v_consultas);

  -- ── 5) Planejamento / KRs ───────────────────────────────────────────────
  DELETE FROM vanguard.kr_evidence_rejections
   WHERE company_id = v_company
      OR review_id IN (SELECT id FROM vanguard.kr_evidence_review WHERE company_id = v_company);
  DELETE FROM vanguard.kr_evidence_feedback WHERE company_id = v_company;
  DELETE FROM vanguard.kr_evidence_review   WHERE company_id = v_company;

  -- ── 6) Devolutiva / reuniões e seus relatórios ──────────────────────────
  DELETE FROM vanguard.report_diffs
   WHERE company_id = v_company OR session_id = ANY (v_consultas);
  DELETE FROM public.consulting_sessions WHERE company_id = v_company;

  -- ── 7) Sessões do diagnóstico e auditoria de marca ──────────────────────
  DELETE FROM vanguard.diagnostic_sessions  WHERE company_id = v_company;
  DELETE FROM vanguard.brand_audit_sessions WHERE company_id = v_company OR user_id = v_user;

  -- ── 8) Health score ─────────────────────────────────────────────────────
  DELETE FROM vanguard.health_score_events WHERE company_id = v_company;

  -- ── 9) Chat da empresa ──────────────────────────────────────────────────
  -- As sugestões saem ANTES das mensagens: as duas FKs delas (company_id e
  -- trigger_message_id) são NO ACTION, e não CASCADE.
  DELETE FROM public.chat_ai_suggestions
   WHERE company_id = v_company OR trigger_message_id = ANY (v_msgs);
  DELETE FROM public.chat_message_reads WHERE message_id = ANY (v_msgs);
  DELETE FROM public.chat_messages      WHERE company_id = v_company;
  DELETE FROM public.chat_participants  WHERE company_id = v_company;

  -- Leituras que ele tenha feito em conversas de OUTRAS empresas. Um cliente
  -- não deveria ter nenhuma; se tiver, é resíduo e sai junto.
  DELETE FROM public.chat_message_reads WHERE user_id = v_user;

  -- ── 10) Tarefas, notas e contatos da empresa ────────────────────────────
  DELETE FROM public.company_tasks    WHERE company_id = v_company;
  DELETE FROM public.company_notes    WHERE company_id = v_company;
  DELETE FROM public.company_contacts WHERE company_id = v_company;

  -- ── 11) Boas-vindas — empresa inteira (ver decisão 1 no cabeçalho) ──────
  DELETE FROM vanguard.user_onboarding WHERE user_id = ANY (v_membros) OR user_id = v_user;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'Reset Vanguard: % linha(s) de onboarding apagada(s) (a empresa toda, pois o marco é da EMPRESA).', v_n;

  -- ── 12) Trilhas e monitorias — só o Bernard (ver decisão 2) ─────────────
  DELETE FROM vanguard.trilha_aula_completions    WHERE user_id = v_user;
  DELETE FROM vanguard.trilha_aula_video_progress WHERE user_id = v_user;
  DELETE FROM vanguard.trilha_aula_likes          WHERE user_id = v_user;
  DELETE FROM vanguard.trilha_aula_ratings        WHERE user_id = v_user;
  DELETE FROM vanguard.trilha_aula_comments       WHERE user_id = v_user;
  DELETE FROM vanguard.trilhas_responses          WHERE user_id = v_user;
  DELETE FROM vanguard.trilhas_responses_archive  WHERE user_id = v_user;
  DELETE FROM vanguard.monitoria_presencas        WHERE user_id = v_user;
  DELETE FROM vanguard.cs_notification_state      WHERE user_id = v_user;

  -- ── 13) Dados da empresa preenchidos pelo cliente ───────────────────────
  DELETE FROM vanguard.company_data WHERE company_id = v_company;

  -- `name`, `source`, `notes`, `is_active` e `chat_recipient_user_id` ficam —
  -- ver "O QUE FICA" no cabeçalho. `is_active` em especial NÃO pode ser
  -- mexido aqui: trg_sync_vanguard_access_with_company revogaria o
  -- entitlement do Vanguard, que é exatamente o que o pedido manda preservar.
  UPDATE shared.companies SET
    journey_status          = 'client_approved_cs',
    trading_name            = NULL,
    cnpj                    = NULL,
    segment                 = NULL,
    number_employees        = NULL,
    website                 = NULL,
    logo_url                = NULL,
    instagram_handle        = NULL,
    linkedin_handle         = NULL,
    tiktok_handle           = NULL,
    years_in_business       = NULL,
    business_units          = NULL,
    has_partners            = NULL,
    services_description    = NULL,
    current_monthly_revenue = NULL,
    projected_annual_revenue = NULL,
    average_ticket          = NULL,
    health_score            = NULL,
    updated_at              = now()
  WHERE id = v_company;

  -- ── 14) Timeline por último (ver decisão 3) ─────────────────────────────
  -- O UPDATE acima acabou de gravar um evento 'journey_status_change' via
  -- trg_log_journey_status_change; este DELETE leva ele junto.
  DELETE FROM public.company_timeline_events WHERE company_id = v_company;

  RAISE NOTICE 'Reset Vanguard: "%" voltou para client_approved_cs com o acesso ao Vanguard intacto.', v_emp_nome;

  -- ── 15) Conferência: varre o que pode ter escapado ──────────────────────
  -- Pega tabela nova criada depois desta migration e que não entrou na lista
  -- acima — sem isto, um dado remanescente passaria silencioso e o cliente não
  -- ficaria realmente "zero km".
  FOR v_tab IN
    SELECT c.table_schema AS sch, c.table_name AS tbl
      FROM information_schema.columns c
     WHERE c.table_schema IN ('vanguard', 'public')
       AND c.column_name  = 'company_id'
       AND c.table_name NOT IN ('company_team_members')  -- carteira do staff, mantida de propósito
       AND EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = c.table_schema
                      AND t.table_name   = c.table_name
                      AND t.table_type   = 'BASE TABLE')
     ORDER BY 1, 2
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE company_id = $1', v_tab.sch, v_tab.tbl)
       INTO v_resto USING v_company;

    IF v_resto > 0 THEN
      RAISE WARNING 'Reset Vanguard: %.% ainda tem % linha(s) da empresa — tabela fora da lista de limpeza, conferir à mão.',
        v_tab.sch, v_tab.tbl, v_resto;
    END IF;
  END LOOP;

  -- Mesma varredura por `user_id`, no schema do produto. Duas tabelas ficam de
  -- fora porque guardam vínculo de STAFF, e não dado de cliente — sem a
  -- exceção elas gerariam um WARNING "conferir à mão" sobre linhas que o
  -- cabeçalho declara mantidas de propósito.
  FOR v_tab IN
    SELECT c.table_schema AS sch, c.table_name AS tbl
      FROM information_schema.columns c
     WHERE c.table_schema = 'vanguard'
       AND c.column_name  = 'user_id'
       AND EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = c.table_schema
                      AND t.table_name   = c.table_name
                      AND t.table_type   = 'BASE TABLE')
     ORDER BY 1, 2
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE user_id = $1', v_tab.sch, v_tab.tbl)
       INTO v_resto USING v_user;

    IF v_resto > 0 THEN
      RAISE WARNING 'Reset Vanguard: sobraram % linha(s) em %.% para o usuário % — conferir à mão.',
        v_resto, v_tab.sch, v_tab.tbl, v_user;
    END IF;
  END LOOP;

  -- ── 16) Informativo: o que ficou de pé de propósito ─────────────────────
  SELECT count(*) INTO v_resto
    FROM shared.company_entitlements
   WHERE company_id = v_company AND product = 'vanguard' AND status IN ('active', 'trialing');
  IF v_resto = 0 THEN
    RAISE WARNING 'Reset Vanguard: a empresa ficou SEM entitlement ativo do Vanguard — o pedido era manter o acesso. Conferir em /hub › Cadastros › Liberar.';
  ELSE
    RAISE NOTICE 'Reset Vanguard: entitlement do Vanguard preservado (% ativo(s)).', v_resto;
  END IF;

  SELECT count(*) INTO v_resto FROM public.company_team_members WHERE company_id = v_company;
  IF v_resto > 0 THEN
    RAISE NOTICE 'Reset Vanguard: % vínculo(s) de staff (CS/consultor) na carteira da empresa — mantido(s) de propósito.', v_resto;
  END IF;

  SELECT count(*) INTO v_resto FROM unnest(v_membros) m WHERE m <> v_user;
  IF v_resto > 0 THEN
    RAISE NOTICE 'Reset Vanguard: a empresa tem outro(s) % membro(s) além do Bernard. O onboarding deles foi apagado (marco da empresa), mas trilhas/monitorias/NPS individuais NÃO — conferir se a equipe quer zerar também.', v_resto;
  END IF;

  SELECT count(*) INTO v_resto FROM public.event_consultation_bookings WHERE lower(client_email) = lower(v_email);
  IF v_resto > 0 THEN
    RAISE NOTICE 'Reset Vanguard: % agendamento(s) de consultoria em evento no e-mail dele — produto diferente, fora do escopo, mantido(s).', v_resto;
  END IF;

  SELECT count(*) INTO v_resto FROM public.client_invites WHERE lower(client_email) = lower(v_email);
  IF v_resto > 0 THEN
    RAISE NOTICE 'Reset Vanguard: % convite(s) de cadastro no histórico do CS — registro interno, mantido(s).', v_resto;
  END IF;
END $$;
