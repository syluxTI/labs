-- Academia — apaga tudo que o aluno LUIS HENRIQUE DA SILVA GOMES
-- (luis@brleducacao.com.br) produziu na Academia do Gestor desde que entrou,
-- para ele recomeçar do zero.
--
-- ATENÇÃO: é uma migration de DADOS, e é IRREVERSÍVEL. Ao mergear na `main` a
-- integração do Supabase roda isto em PRODUÇÃO automaticamente.
--
-- O QUE SAI: a matrícula e tudo que pende dela — progresso das boas-vindas,
-- diagnóstico (sessões, respostas, notas por bloco, relatório), reuniões
-- (devolutiva inclusive), mensagens do chat e leituras, aulas concluídas,
-- progresso de vídeo, provas e respostas, log de atividade, acessos diários e
-- sequência. Sai também o carimbo `trilha_aberta_em` dado em 20260914120000,
-- que mora na matrícula.
--
-- O QUE FICA: login (auth.users), perfil, empresa e a liberação da Academia
-- para a empresa (company_entitlements). No próximo acesso
-- `academia.ensure_matricula()` cria uma matrícula nova e ele começa pelas
-- boas-vindas.
--
-- ORDEM COM 20260915190000: aquela migration roda DEPOIS desta e recria a
-- matrícula já com a devolutiva realizada e a trilha aberta. As duas juntas =
-- dados antigos apagados + aluno liberado para a trilha.
--
-- FORA DO ALCANCE DO SQL:
--   • Arquivos no Storage (buckets `academia-chat` e `academia-comprovacoes`,
--     pasta = id da matrícula). O Supabase bloqueia DELETE direto em
--     storage.objects; a pasta é registrada no NOTICE abaixo para apagar pelo
--     Dashboard › Storage.
--   • Eventos já criados no Google Agenda para as reuniões.
--
-- Chaveado pelo user_id, e não pelo nome: há três "Luis Henrique" em
-- `profiles` (ver 20260914120000). No banco local a linha não existe e o bloco
-- não faz nada.

DO $$
DECLARE
  v_user  constant uuid := '18c92d17-895f-42dd-9985-e77eb8b20b8d';
  v_mats  uuid[];
  v_sess  uuid[];
  v_tent  uuid[];
  v_n     int;
BEGIN
  SELECT array_agg(m.id) INTO v_mats FROM academia.matriculas m WHERE m.user_id = v_user;

  IF v_mats IS NULL THEN
    RAISE NOTICE 'Reset Academia: usuário % sem matrícula neste banco — nada a fazer.', v_user;
    RETURN;
  END IF;

  RAISE NOTICE 'Reset Academia: user %, matrículas % (pastas no Storage academia-chat/academia-comprovacoes)',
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

  RAISE NOTICE 'Reset Academia: % matrícula(s) apagada(s) com todos os dados do aluno.', v_n;
END $$;
