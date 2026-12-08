-- Academia do Gestor — apaga TUDO que o aluno LUIS HENRIQUE DA SILVA GOMES
-- (luis@brleducacao.com.br) produziu na Academia. Pedido da equipe (2026-09-21).
--
-- ATENÇÃO: é uma migration de DADOS e é IRREVERSÍVEL. Ao mergear na `main` a
-- integração do Supabase roda isto em PRODUÇÃO automaticamente.
--
-- É a mesma limpeza de 20260915180000. Aquela já rodou; esta apaga o que ele
-- produziu depois — inclusive a matrícula recriada por 20260915190000, com o
-- carimbo `trilha_aberta_em` que aquela migration e 20260914120000 deram.
--
-- O QUE SAI: a matrícula e tudo que pende dela — progresso das boas-vindas,
-- diagnóstico (sessões, respostas, notas por bloco, relatório), reuniões
-- (devolutiva inclusive, com ata e transcrição), mensagens do chat e leituras,
-- aulas concluídas, progresso de vídeo, provas/tentativas e respostas, log de
-- atividade, acessos diários e sequência.
--
-- O QUE FICA, de propósito:
--   • Login (auth.users), perfil, empresa e a liberação da Academia para a
--     empresa (shared.company_entitlements) — as OUTRAS ÁREAS ficam intactas.
--   • O CATÁLOGO da Academia (módulos, aulas, materiais, avaliações, questões,
--     disciplinas, modelo de certificado, perguntas do diagnóstico): é global,
--     não é dado de aluno.
--   • Se ele constar como STAFF da Academia (linha em `cs_pool`, ou
--     `consultant_user_id` / `cs_user_id` / `*_approved_by` em registros de
--     OUTROS alunos): nada disso é tocado, senão quebraria a trilha de outra
--     pessoa. O bloco final lista no log o que sobrou nesse formato.
--
-- EFEITO PRÁTICO: sem matrícula, no próximo acesso `ensure_matricula()` cria
-- uma nova e ele recomeça pelas BOAS-VINDAS, com a trilha TRAVADA (a liberação
-- permanente morava na matrícula apagada). Se a equipe quiser ele liberado de
-- novo, use `staff_destravar_trilha()` no painel.
--
-- FORA DO ALCANCE DO SQL:
--   • Arquivos no Storage: buckets `academia-chat` e `academia-comprovacoes`,
--     pasta = id da matrícula. O Supabase bloqueia DELETE direto em
--     storage.objects; as pastas saem no NOTICE abaixo, para apagar pelo
--     Dashboard › Storage. (`academia-certificados` guarda só o modelo global e
--     `academia-materiais`/`academia-capas` são catálogo — nada dele lá.)
--   • Eventos já criados no Google Agenda para as reuniões apagadas.
--
-- Chaveado pelo user_id, e não pelo nome: há três "Luis Henrique" em
-- `profiles`. No banco local a linha não existe e o bloco não faz nada.

DO $$
DECLARE
  v_user  constant uuid := '18c92d17-895f-42dd-9985-e77eb8b20b8d';
  v_mats  uuid[];
  v_sess  uuid[];
  v_tent  uuid[];
  v_n     int;
  v_tab   record;
  v_resto bigint;
BEGIN
  SELECT array_agg(m.id) INTO v_mats FROM academia.matriculas m WHERE m.user_id = v_user;

  IF v_mats IS NULL THEN
    RAISE NOTICE 'Exclusão Academia: usuário % sem matrícula neste banco — nada a fazer.', v_user;
    RETURN;
  END IF;

  RAISE NOTICE 'Exclusão Academia: user %, matrículas % (apagar também as pastas de mesmo id nos buckets academia-chat e academia-comprovacoes)',
    v_user, v_mats;

  SELECT array_agg(s.id) INTO v_sess FROM academia.diagnostico_sessoes s WHERE s.matricula_id = ANY (v_mats);
  SELECT array_agg(t.id) INTO v_tent FROM academia.tentativas          t WHERE t.matricula_id = ANY (v_mats);

  -- Netos primeiro: as FKs deles são ON DELETE RESTRICT.
  DELETE FROM academia.respostas                WHERE tentativa_id = ANY (COALESCE(v_tent, '{}'));
  DELETE FROM academia.diagnostico_respostas    WHERE sessao_id    = ANY (COALESCE(v_sess, '{}'));
  DELETE FROM academia.diagnostico_bloco_scores WHERE sessao_id    = ANY (COALESCE(v_sess, '{}'));

  -- Filhos da matrícula. Os CASCADE (mensagens, meetings, acessos_diarios,
  -- sequencia) vão explícitos também, para ninguém depender de lembrar da FK.
  DELETE FROM academia.tentativas            WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.diagnostico_sessoes   WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.aula_completions      WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.aula_video_progress   WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.boas_vindas_progresso WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.atividade_log         WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.mensagem_leituras     WHERE user_id = v_user;
  DELETE FROM academia.mensagens             WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.meetings              WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.acessos_diarios       WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.sequencia             WHERE matricula_id = ANY (v_mats);

  DELETE FROM academia.matriculas WHERE id = ANY (v_mats);
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RAISE NOTICE 'Exclusão Academia: % matrícula(s) apagada(s) com todos os dados do aluno.', v_n;

  -- Conferência: varre TODA tabela do schema `academia` que tenha coluna
  -- `user_id` e avisa se sobrou linha dele. Pega tabela nova criada depois
  -- desta migration sem entrar na lista acima. `cs_pool` fica de fora: é
  -- vínculo de staff, não dado de aluno (ver cabeçalho).
  FOR v_tab IN
    SELECT c.table_name
      FROM information_schema.columns c
     WHERE c.table_schema = 'academia'
       AND c.column_name  = 'user_id'
       AND c.table_name  <> 'cs_pool'
       AND EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = 'academia'
                      AND t.table_name   = c.table_name
                      AND t.table_type   = 'BASE TABLE')
     ORDER BY c.table_name
  LOOP
    EXECUTE format('SELECT count(*) FROM academia.%I WHERE user_id = $1', v_tab.table_name)
       INTO v_resto USING v_user;

    IF v_resto > 0 THEN
      RAISE WARNING 'Exclusão Academia: sobraram % linha(s) em academia.% para o usuário % — conferir à mão.',
        v_resto, v_tab.table_name, v_user;
    END IF;
  END LOOP;

  -- Só informativo: vínculos de staff que ficam de pé de propósito.
  IF EXISTS (SELECT 1 FROM academia.cs_pool WHERE user_id = v_user) THEN
    RAISE NOTICE 'Exclusão Academia: usuário % segue no cs_pool (staff) — mantido de propósito.', v_user;
  END IF;

  SELECT count(*) INTO v_resto FROM academia.matriculas WHERE cs_user_id = v_user;
  IF v_resto > 0 THEN
    RAISE NOTICE 'Exclusão Academia: usuário % é CS de % matrícula(s) de outros alunos — mantido de propósito.',
      v_user, v_resto;
  END IF;

  SELECT count(*) INTO v_resto FROM academia.meetings WHERE consultant_user_id = v_user;
  IF v_resto > 0 THEN
    RAISE NOTICE 'Exclusão Academia: usuário % é professor/CS em % reunião(ões) de outros alunos — mantido de propósito.',
      v_user, v_resto;
  END IF;
END $$;
