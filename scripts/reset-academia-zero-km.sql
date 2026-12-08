-- ============================================================================
-- Academia do Gestor — zera a base de ALUNOS, mantendo o curso
-- ============================================================================
-- Tira TODOS os alunos da Academia e apaga o avanço e a agenda deles, para que
-- a Academia receba os próximos usuários em estado zero quilômetro. O conteúdo
-- (disciplinas, módulos, aulas, avaliações, questões, materiais, passos de
-- boas-vindas, blocos e perguntas do diagnóstico) NÃO é tocado.
--
-- ⚠️ IRREVERSÍVEL e sem tabela de arquivo: diferente do reset de trilhas do
--    Vanguard, aqui nada é guardado antes de apagar. Rode o PASSO 1, leia os
--    números, e só então o PASSO 2 com `v_confirmar := true`.
--
-- ── O QUE É APAGADO ─────────────────────────────────────────────────────────
--   Matrículas e tudo que pende delas:
--     • academia.matriculas                 (o "aluno" da Academia)
--     • academia.meetings                   (agenda: devolutivas e mentorias)
--     • academia.mensagens + mensagem_leituras
--     • academia.acessos_diarios, academia.sequencia
--     • academia.atividade_log
--     • academia.aula_completions, academia.aula_video_progress
--     • academia.boas_vindas_progresso
--     • academia.tentativas + academia.respostas (provas feitas)
--     • academia.diagnostico_sessoes + respostas + bloco_scores
--   Acesso (opcional, `v_tirar_acesso`):
--     • shared.user_roles_v2  — só `product='academia' AND role='client'`
--     • shared.company_entitlements — `product='academia'` vai para 'revoked'
--
-- ── O QUE FICA, DE PROPÓSITO ────────────────────────────────────────────────
--   • O CURSO inteiro: disciplinas, módulos, aulas, avaliações, questões,
--     materiais, passos de boas-vindas, blocos/perguntas do diagnóstico,
--     certificado_modelo. É catálogo, não dado de aluno.
--   • academia.cs_pool — quais consultores atendem a Academia, config de staff.
--   • Login (auth.users), shared.profiles, a empresa e a pertença dela
--     (shared.users_companies). Estes alunos TAMBÉM são usuários de Vanguard,
--     Maestro, Core, Match, Atlas e Salus: apagar a conta os derrubaria de
--     todos os produtos. Aqui eles só deixam de ser alunos da Academia.
--   • O acesso do STAFF à área administrativa: `academia.has_access()` libera
--     por `public.is_internal_staff()`, que este script não toca. Só o papel
--     `client` é removido, nunca um papel de staff do produto.
--   • academia.diagnostico_importacoes — log de importação feito pela equipe.
--
-- ── DEPOIS DO RESET ─────────────────────────────────────────────────────────
--   Um usuário novo, numa empresa com a Academia liberada, chama
--   `academia.ensure_matricula()` no primeiro acesso e ganha matrícula nova em
--   `etapa = 'boas_vindas'`, progresso 0. É o zero quilômetro.
--   Com `v_tirar_acesso := true`, liberar a Academia de novo para alguém é
--   Hub › Liberar acesso (entitlement da empresa) — como para qualquer produto.
--
-- ── FORA DO ALCANCE DO SQL (precisa de mão no Dashboard) ────────────────────
--   • Eventos no Google Agenda das reuniões apagadas (todas as 11 de hoje são
--     de datas passadas — 17/09 a 05/10/2026 — então não há convite futuro
--     para cancelar; confira no PASSO 1 se isso continua verdade).
--   • Storage `academia-chat`: os anexos das mensagens apagadas ficam órfãos
--     (3 arquivos hoje). Os buckets `academia-capas` e `academia-materiais`
--     são do curso e devem permanecer.
--
-- ── COMO RODAR ──────────────────────────────────────────────────────────────
--   Stack local:
--     docker exec -i $(docker ps --format '{{.Names}}' | grep supabase_db) \
--       psql -U postgres -d postgres -f - < scripts/reset-academia-zero-km.sql
--
--   Preview branch / produção: cole UMA SEÇÃO POR VEZ no SQL editor do Supabase
--   (Dashboard › SQL Editor). Nunca o arquivo inteiro de uma vez.
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- PASSO 1 — PRÉVIA (read-only). Confira os números antes de apagar.
-- ════════════════════════════════════════════════════════════════════════════
  SELECT 1 AS ord, 'alunos (matriculas)'              AS item, count(*)::text AS qtd FROM academia.matriculas
UNION ALL SELECT 1, 'empresas com aluno',  count(DISTINCT company_id)::text FROM academia.matriculas
UNION ALL SELECT 2, 'agenda (meetings)',   count(*)::text FROM academia.meetings
UNION ALL SELECT 2, 'agenda · reuniões com data FUTURA (confira!)',
          count(*)::text FROM academia.meetings WHERE session_date >= current_date
UNION ALL SELECT 2, 'agenda · com evento no Google',
          count(google_calendar_event_id)::text FROM academia.meetings
UNION ALL SELECT 3, 'aulas concluídas',    count(*)::text FROM academia.aula_completions
UNION ALL SELECT 3, 'progresso de vídeo',  count(*)::text FROM academia.aula_video_progress
UNION ALL SELECT 3, 'passos de boas-vindas feitos', count(*)::text FROM academia.boas_vindas_progresso
UNION ALL SELECT 3, 'sequência (ofensiva)', count(*)::text FROM academia.sequencia
UNION ALL SELECT 3, 'acessos diários',     count(*)::text FROM academia.acessos_diarios
UNION ALL SELECT 3, 'log de atividade',    count(*)::text FROM academia.atividade_log
UNION ALL SELECT 4, 'provas · tentativas', count(*)::text FROM academia.tentativas
UNION ALL SELECT 4, 'provas · respostas',  count(*)::text FROM academia.respostas
UNION ALL SELECT 5, 'diagnóstico · sessões',      count(*)::text FROM academia.diagnostico_sessoes
UNION ALL SELECT 5, 'diagnóstico · respostas',    count(*)::text FROM academia.diagnostico_respostas
UNION ALL SELECT 5, 'diagnóstico · notas de bloco', count(*)::text FROM academia.diagnostico_bloco_scores
UNION ALL SELECT 6, 'chat · mensagens',    count(*)::text FROM academia.mensagens
UNION ALL SELECT 6, 'chat · leituras',     count(*)::text FROM academia.mensagem_leituras
UNION ALL SELECT 7, 'ACESSO · papéis client no produto academia',
          count(*)::text FROM shared.user_roles_v2 WHERE product = 'academia' AND role = 'client'
UNION ALL SELECT 7, 'ACESSO · papéis NÃO-client (preservados)',
          count(*)::text FROM shared.user_roles_v2 WHERE product = 'academia' AND role <> 'client'
UNION ALL SELECT 7, 'ACESSO · entitlements ativos da Academia',
          count(*)::text FROM shared.company_entitlements
           WHERE product = 'academia' AND status IN ('active', 'trialing')
UNION ALL SELECT 9, 'FICA · disciplinas',  count(*)::text FROM academia.disciplinas
UNION ALL SELECT 9, 'FICA · módulos',      count(*)::text FROM academia.modulos
UNION ALL SELECT 9, 'FICA · aulas',        count(*)::text FROM academia.aulas
UNION ALL SELECT 9, 'FICA · avaliações',   count(*)::text FROM academia.avaliacoes
UNION ALL SELECT 9, 'FICA · questões',     count(*)::text FROM academia.questoes
UNION ALL SELECT 9, 'FICA · materiais',    count(*)::text FROM academia.materiais
UNION ALL SELECT 9, 'FICA · passos de boas-vindas', count(*)::text FROM academia.boas_vindas_passos
UNION ALL SELECT 9, 'FICA · blocos do diagnóstico', count(*)::text FROM academia.diagnostico_blocos
UNION ALL SELECT 9, 'FICA · perguntas do diagnóstico', count(*)::text FROM academia.diagnostico_perguntas
UNION ALL SELECT 9, 'FICA · cs_pool',      count(*)::text FROM academia.cs_pool
ORDER BY ord, item;

-- Quem perde a matrícula (e o que mais cada um usa na plataforma):
SELECT u.email,
       m.etapa::text AS etapa,
       round(m.progresso_pct, 1) AS pct,
       m.created_at::date AS matriculado_em,
       (SELECT string_agg(DISTINCT r.product::text, ',' ORDER BY r.product::text)
          FROM shared.user_roles_v2 r WHERE r.user_id = m.user_id) AS papeis_em_outros_produtos
  FROM academia.matriculas m
  JOIN auth.users u ON u.id = m.user_id
 ORDER BY m.created_at;


-- ════════════════════════════════════════════════════════════════════════════
-- PASSO 2 — O RESET. Irreversível.
-- Ponha v_confirmar := true e rode.
-- ════════════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  -- Trava: enquanto for false o bloco aborta sem apagar nada. É proposital —
  -- um copy/paste sem ler o PASSO 1 não pode zerar a Academia.
  v_confirmar    constant boolean := false;
  -- false = só o avanço é apagado; quem já tem acesso volta a entrar e recebe
  --         uma matrícula nova em branco no próximo login. É o default, e foi
  --         o escolhido no reset de 2026-10-18.
  -- true  = os alunos também PERDEM o acesso (papel client + entitlement da
  --         empresa revogado). A Academia fica vazia de verdade: ninguém entra
  --         até ser liberado de novo no Hub › Liberar acesso.
  v_tirar_acesso constant boolean := false;

  v_mat      uuid[];
  v_sessoes  uuid[];
  v_n        int;
  v_resto    bigint;
  v_tab      record;
BEGIN
  IF NOT v_confirmar THEN
    RAISE EXCEPTION 'Reset Academia: ENSAIO. Rode o PASSO 1, confira os números e ponha v_confirmar := true. Nada foi apagado.';
  END IF;

  -- ── 1) Coletar os pais antes de apagá-los ─────────────────────────────────
  SELECT coalesce(array_agg(m.id), '{}') INTO v_mat FROM academia.matriculas m;
  SELECT coalesce(array_agg(s.id), '{}') INTO v_sessoes
    FROM academia.diagnostico_sessoes s WHERE s.matricula_id = ANY (v_mat);

  IF array_length(v_mat, 1) IS NULL THEN
    RAISE NOTICE 'Reset Academia: nenhuma matrícula — a base de alunos já está vazia.';
  ELSE
    RAISE NOTICE 'Reset Academia: % matrícula(s) e % sessão(ões) de diagnóstico no alvo.',
      array_length(v_mat, 1), coalesce(array_length(v_sessoes, 1), 0);
  END IF;

  -- ── 2) Provas (netos primeiro: respostas → tentativas) ────────────────────
  DELETE FROM academia.respostas
   WHERE tentativa_id IN (SELECT t.id FROM academia.tentativas t WHERE t.matricula_id = ANY (v_mat));
  DELETE FROM academia.tentativas WHERE matricula_id = ANY (v_mat);

  -- ── 3) Diagnóstico (respostas e notas antes das sessões) ──────────────────
  DELETE FROM academia.diagnostico_respostas     WHERE sessao_id = ANY (v_sessoes);
  DELETE FROM academia.diagnostico_bloco_scores  WHERE sessao_id = ANY (v_sessoes);
  DELETE FROM academia.diagnostico_sessoes       WHERE matricula_id = ANY (v_mat);

  -- ── 4) Trilha e boas-vindas ───────────────────────────────────────────────
  DELETE FROM academia.boas_vindas_progresso WHERE matricula_id = ANY (v_mat);
  DELETE FROM academia.aula_video_progress   WHERE matricula_id = ANY (v_mat);
  DELETE FROM academia.aula_completions      WHERE matricula_id = ANY (v_mat);
  DELETE FROM academia.atividade_log         WHERE matricula_id = ANY (v_mat);

  -- ── 5) As matrículas ──────────────────────────────────────────────────────
  -- CASCADE leva meetings (agenda), mensagens (e mensagem_leituras),
  -- acessos_diarios e sequencia. As FKs acima são RESTRICT: por isso vêm antes.
  DELETE FROM academia.matriculas WHERE id = ANY (v_mat);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'Reset Academia: % matrícula(s) apagada(s).', v_n;

  -- ── 6) Acesso ─────────────────────────────────────────────────────────────
  IF v_tirar_acesso THEN
    -- Só `client`: um papel de staff do produto (se existir algum dia) fica.
    DELETE FROM shared.user_roles_v2 WHERE product = 'academia' AND role = 'client';
    GET DIAGNOSTICS v_n = ROW_COUNT;
    RAISE NOTICE 'Reset Academia: % papel(éis) client removido(s).', v_n;

    UPDATE shared.company_entitlements
       SET status = 'revoked', updated_at = now()
     WHERE product = 'academia' AND status IN ('active', 'trialing');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    RAISE NOTICE 'Reset Academia: % entitlement(s) de empresa revogado(s).', v_n;
  ELSE
    RAISE NOTICE 'Reset Academia: acesso MANTIDO (v_tirar_acesso = false) — quem entrar ganha matrícula nova em branco.';
  END IF;

  -- ── 7) Conferência: nada de aluno pode ter sobrado ────────────────────────
  FOR v_tab IN
    SELECT unnest(ARRAY[
      'matriculas', 'meetings', 'mensagens', 'mensagem_leituras', 'acessos_diarios',
      'sequencia', 'atividade_log', 'aula_completions', 'aula_video_progress',
      'boas_vindas_progresso', 'tentativas', 'respostas',
      'diagnostico_sessoes', 'diagnostico_respostas', 'diagnostico_bloco_scores'
    ]) AS t
  LOOP
    EXECUTE format('SELECT count(*) FROM academia.%I', v_tab.t) INTO v_resto;
    IF v_resto > 0 THEN
      RAISE EXCEPTION 'Reset Academia ABORTADO no fim: academia.% ainda tem % linha(s). A transação inteira foi desfeita.',
        v_tab.t, v_resto;
    END IF;
  END LOOP;

  RAISE NOTICE 'Reset Academia: base de alunos zerada. O curso (aulas, provas, materiais) está intacto.';
END $$;
