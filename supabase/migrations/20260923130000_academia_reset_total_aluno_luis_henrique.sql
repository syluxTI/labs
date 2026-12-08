-- Academia do Gestor — devolve o aluno LUIS HENRIQUE DA SILVA GOMES
-- (luis@brleducacao.com.br) ao estado de ALUNO NOVO, do zero. Pedido da equipe
-- (2026-09-23).
--
-- ATENÇÃO: é uma migration de DADOS e é IRREVERSÍVEL. Ao mergear na `main` a
-- integração do Supabase roda isto em PRODUÇÃO automaticamente. Não existe
-- desfazer: o que sai daqui não está em lugar nenhum.
--
-- É o QUARTO reset do mesmo aluno — 20260915180000, 20260921180000 e
-- 20260922130000 vieram antes. Aquelas já rodaram; esta apaga o que ele
-- produziu DEPOIS da última (respostas de diagnóstico, aulas, provas, reuniões,
-- mensagens) e recomeça a contagem.
--
-- O CORPO É IDÊNTICO ao de 20260922130000, de propósito. O schema `academia`
-- não ganhou nenhuma tabela nova desde lá — as duas migrations no meio
-- (20260922140000, aula 4 do módulo 2; 20260923120000, aula sem gate de
-- exercício) mexem só no CATÁLOGO. Reescrever a limpeza para "melhorar" um
-- script destrutivo que já rodou três vezes sem incidente é trocar risco por
-- nada; as duas varreduras no fim continuam sendo a rede para tabela nova que
-- apareça depois desta.
--
-- COMO ELE VOLTA A SER ALUNO NOVO: sem matrícula, no próximo acesso
-- `academia.ensure_matricula()` cria outra a partir do entitlement da empresa
-- (que fica intacto) e ele recomeça pelas BOAS-VINDAS, com a trilha TRAVADA —
-- qualquer liberação anterior morava na matrícula apagada. Se a equipe quiser
-- liberá-lo de novo sem devolutiva, use `staff_destravar_trilha()`.
--
-- O QUE SAI: a matrícula e tudo que pende dela — progresso das boas-vindas,
-- diagnóstico (sessões, respostas, notas por bloco, relatório), reuniões
-- (devolutiva inclusive, com ata e transcrição), mensagens do chat e as
-- leituras delas, aulas concluídas, progresso de vídeo, provas/tentativas e
-- respostas, log de atividade, acessos diários e sequência.
--
-- O QUE FICA, de propósito:
--   • Login (auth.users), perfil, empresa e a liberação da Academia para a
--     empresa (shared.company_entitlements) — as OUTRAS ÁREAS ficam intactas.
--     "Usuário novo" aqui é dentro da Academia; apagar o auth.user tiraria o
--     acesso dele ao Vanguard, CORE e Maestro junto, que ninguém pediu.
--   • O CATÁLOGO da Academia (módulos, aulas, materiais, avaliações, questões,
--     disciplinas, modelo de certificado, perguntas do diagnóstico e o mapa
--     `especialidade_da_area`): é global, não é dado de aluno.
--   • `diagnostico_importacoes`: trabalho de admin sobre o catálogo, chaveado
--     por `created_by`/`applied_by`, não por `user_id`. Não é dado de aluno.
--   • Se ele constar como STAFF da Academia (linha em `cs_pool`, ou
--     `consultant_user_id` / `cs_user_id` / `*_approved_by` em registros de
--     OUTROS alunos): nada disso é tocado, senão quebraria a trilha de outra
--     pessoa. O bloco final lista no log o que sobrou nesse formato.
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
  v_email text;
  v_nome  text;
  v_mats  uuid[];
  v_sess  uuid[];
  v_tent  uuid[];
  v_n     int;
  v_tab   record;
  v_resto bigint;
BEGIN
  SELECT p.email, p.full_name INTO v_email, v_nome
    FROM shared.profiles p WHERE p.id = v_user;

  IF NOT FOUND THEN
    RAISE NOTICE 'Reset Academia: usuário % não existe neste banco — nada a fazer.', v_user;
    RETURN;
  END IF;

  -- Trava de identidade. A migration apaga dados de forma irreversível a partir
  -- de um UUID escrito à mão; se esse UUID um dia apontar para outra pessoa, o
  -- certo é ABORTAR o deploy e não apagar nada. Nome em vez de só e-mail porque
  -- e-mail corporativo muda; 'henrique' + 'gomes' em vez de 'luis henrique'
  -- porque o acento de "Luís" faria o LIKE falhar.
  IF lower(coalesce(v_email, '')) <> 'luis@brleducacao.com.br'
     AND NOT (lower(coalesce(v_nome, '')) LIKE '%henrique%'
              AND lower(coalesce(v_nome, '')) LIKE '%gomes%') THEN
    RAISE EXCEPTION 'Reset Academia ABORTADO: o usuário % é "%" <%>, que não é o aluno alvo (LUIS HENRIQUE DA SILVA GOMES). Nada foi apagado.',
      v_user, coalesce(v_nome, '(sem nome)'), coalesce(v_email, '(sem e-mail)');
  END IF;

  SELECT array_agg(m.id) INTO v_mats FROM academia.matriculas m WHERE m.user_id = v_user;

  IF v_mats IS NULL THEN
    RAISE NOTICE 'Reset Academia: % <%> já está sem matrícula — nada a apagar.', v_nome, v_email;
    RETURN;
  END IF;

  RAISE NOTICE 'Reset Academia: % <%>, matrículas % (apagar também as pastas de mesmo id nos buckets academia-chat e academia-comprovacoes)',
    v_nome, v_email, v_mats;

  SELECT array_agg(s.id) INTO v_sess FROM academia.diagnostico_sessoes s WHERE s.matricula_id = ANY (v_mats);
  SELECT array_agg(t.id) INTO v_tent FROM academia.tentativas          t WHERE t.matricula_id = ANY (v_mats);

  -- Netos primeiro: as FKs deles são ON DELETE RESTRICT.
  DELETE FROM academia.respostas                WHERE tentativa_id = ANY (COALESCE(v_tent, '{}'));
  DELETE FROM academia.diagnostico_respostas    WHERE sessao_id    = ANY (COALESCE(v_sess, '{}'));
  DELETE FROM academia.diagnostico_bloco_scores WHERE sessao_id    = ANY (COALESCE(v_sess, '{}'));

  -- Leituras das mensagens DELE, de quem quer que as tenha lido. O CASCADE da
  -- FK já faria isto ao apagar a mensagem; vai explícito para não depender de
  -- lembrar da FK.
  DELETE FROM academia.mensagem_leituras l
   WHERE EXISTS (SELECT 1 FROM academia.mensagens m
                  WHERE m.id = l.mensagem_id
                    AND m.matricula_id = ANY (v_mats));

  -- Filhos da matrícula. Os CASCADE (mensagens, meetings, acessos_diarios,
  -- sequencia) vão explícitos também, pelo mesmo motivo.
  DELETE FROM academia.tentativas            WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.diagnostico_sessoes   WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.aula_completions      WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.aula_video_progress   WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.boas_vindas_progresso WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.atividade_log         WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.mensagens             WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.meetings              WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.acessos_diarios       WHERE matricula_id = ANY (v_mats);
  DELETE FROM academia.sequencia             WHERE matricula_id = ANY (v_mats);

  -- Conferência ANTES do golpe final: varre TODA tabela do schema `academia`
  -- com coluna `matricula_id` e avisa se sobrou linha das matrículas dele.
  -- Pega tabela nova criada depois desta migration e que não entrou na lista
  -- acima — sem isto, uma FK RESTRICT faria o DELETE abaixo estourar com uma
  -- mensagem do Postgres que não diz o que fazer.
  FOR v_tab IN
    SELECT c.table_name
      FROM information_schema.columns c
     WHERE c.table_schema = 'academia'
       AND c.column_name  = 'matricula_id'
       AND EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = 'academia'
                      AND t.table_name   = c.table_name
                      AND t.table_type   = 'BASE TABLE')
     ORDER BY c.table_name
  LOOP
    EXECUTE format('SELECT count(*) FROM academia.%I WHERE matricula_id = ANY ($1)', v_tab.table_name)
       INTO v_resto USING v_mats;

    IF v_resto > 0 THEN
      RAISE WARNING 'Reset Academia: academia.% ainda tem % linha(s) da matrícula — tabela fora da lista de limpeza, conferir à mão.',
        v_tab.table_name, v_resto;
    END IF;
  END LOOP;

  DELETE FROM academia.matriculas WHERE id = ANY (v_mats);
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RAISE NOTICE 'Reset Academia: % matrícula(s) apagada(s). No próximo acesso ele recomeça pelas boas-vindas, com a trilha travada.', v_n;

  -- Mesma varredura, agora por `user_id`: pega dado de aluno que não pendure na
  -- matrícula. Duas tabelas ficam de fora porque guardam vínculo de STAFF, e
  -- não dado de aluno — sem a exceção elas geram um WARNING "conferir à mão"
  -- sobre linhas que o NOTICE logo abaixo declara mantidas de propósito, e
  -- quem lê o log do deploy não tem como saber qual das duas mensagens vale:
  --   • `cs_pool`             — o vínculo de staff em si.
  --   • `mensagem_leituras`   — o que ele leu em conversas de OUTROS alunos.
  FOR v_tab IN
    SELECT c.table_name
      FROM information_schema.columns c
     WHERE c.table_schema = 'academia'
       AND c.column_name  = 'user_id'
       AND c.table_name NOT IN ('cs_pool', 'mensagem_leituras')
       AND EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = 'academia'
                      AND t.table_name   = c.table_name
                      AND t.table_type   = 'BASE TABLE')
     ORDER BY c.table_name
  LOOP
    EXECUTE format('SELECT count(*) FROM academia.%I WHERE user_id = $1', v_tab.table_name)
       INTO v_resto USING v_user;

    IF v_resto > 0 THEN
      RAISE WARNING 'Reset Academia: sobraram % linha(s) em academia.% para o usuário % — conferir à mão.',
        v_resto, v_tab.table_name, v_user;
    END IF;
  END LOOP;

  -- Só informativo: vínculos de staff que ficam de pé de propósito.
  IF EXISTS (SELECT 1 FROM academia.cs_pool WHERE user_id = v_user) THEN
    RAISE NOTICE 'Reset Academia: % segue no cs_pool (staff) — mantido de propósito.', v_nome;
  END IF;

  SELECT count(*) INTO v_resto FROM academia.matriculas WHERE cs_user_id = v_user;
  IF v_resto > 0 THEN
    RAISE NOTICE 'Reset Academia: % é CS de % matrícula(s) de outros alunos — mantido de propósito.',
      v_nome, v_resto;
  END IF;

  SELECT count(*) INTO v_resto FROM academia.meetings WHERE consultant_user_id = v_user;
  IF v_resto > 0 THEN
    RAISE NOTICE 'Reset Academia: % é consultor/CS em % reunião(ões) de outros alunos — mantido de propósito.',
      v_nome, v_resto;
  END IF;

  SELECT count(*) INTO v_resto FROM academia.mensagem_leituras WHERE user_id = v_user;
  IF v_resto > 0 THEN
    RAISE NOTICE 'Reset Academia: % tem % leitura(s) de mensagem em conversas de outros alunos (staff) — mantidas de propósito.',
      v_nome, v_resto;
  END IF;
END $$;
