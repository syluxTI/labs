-- Academia — libera a TRILHA para CLIENTETESTADOR@teste.com IGNORANDO a
-- devolutiva (a reunião do Meet).
--
-- Liberação pedida pela equipe (2026-09-21), fora do fluxo normal. É uma
-- migration de DADOS: ao mergear na `main` roda em PRODUÇÃO.
--
-- COMO DIFERE DA 20260915190000 (liberação do Luis Henrique): aquela FORJAVA
-- uma devolutiva realizada — criava/ajustava uma linha em `academia.meetings`
-- para que `devolutiva_realizada()` passasse a responder true. Aqui não: o
-- pedido é explicitamente "ignorando a reunião do meet", então NENHUMA reunião
-- é criada, movida ou marcada como realizada. A agenda do aluno continua
-- contando a verdade.
--
-- E isso basta porque o portão da trilha é o carimbo `trilha_aberta_em`, e só
-- ele: em `minha_jornada()` a aba `trilha` entra com `m.trilha_aberta_em IS NOT
-- NULL`, sem consultar a devolutiva. A devolutiva só aparece na condição de
-- `abrir_trilha_se_puder()`, que é o caminho AUTOMÁTICO — e essa função nunca
-- APAGA o carimbo, só escreve quando ele é NULL. Ou seja: carimbar à mão é
-- estável, ninguém fecha a trilha embaixo do aluno depois.
--
-- O QUE FAZ, para a matrícula do aluno:
--   1. Matrícula — se não houver, cria como `ensure_matricula()` criaria: a
--      única empresa dele com Academia ativa. Com zero ou mais de uma, aborta
--      com NOTICE em vez de escolher por conta própria.
--   2. Etapa → `trilha` (Início e Diagnóstico deixam de mandar esperar). A
--      etapa guardada não é o portão, mas é o que os cartões do Início leem.
--   3. Trilha aberta — o carimbo monotônico `trilha_aberta_em`, o mesmo que
--      `staff_destravar_trilha()` escreve. Abre a aba Trilha.
--
-- AULAS: não existe liberação por aluno. Com a trilha aberta vale a regra do
-- curso — a primeira aula abre, e as seguintes abrem conforme ele conclui as
-- anteriores e passa nas provas (`is_aula_unlocked`, `modulo_liberado`).
--
-- O RELATÓRIO do diagnóstico não é tocado: segue dependendo de alguém clicar
-- em "Liberar para o aluno". A ABA REUNIÕES também não: ela abre com o
-- diagnóstico concluído ou com qualquer reunião marcada, e não com a trilha.
--
-- Chaveado pelo e-mail (o user_id não é conhecido fora de produção). Onde o
-- usuário não existe — banco local, preview — o bloco não faz nada.

DO $$
DECLARE
  v_email     constant text := 'clientetestador@teste.com';
  v_user      uuid;
  v_qtd       int;
  v_matricula uuid;
  v_company   uuid;
BEGIN
  SELECT count(*), (array_agg(u.id ORDER BY u.created_at))[1]
    INTO v_qtd, v_user
    FROM auth.users u
   WHERE lower(u.email) = v_email;

  IF v_qtd = 0 THEN
    RAISE NOTICE 'Liberação Academia: usuário % não existe neste banco — nada a fazer.', v_email;
    RETURN;
  ELSIF v_qtd > 1 THEN
    RAISE NOTICE 'Liberação Academia: % contas com o e-mail % — ambíguo, nada liberado.', v_qtd, v_email;
    RETURN;
  END IF;

  -- 1. Matrícula ---------------------------------------------------------------
  SELECT m.id, m.company_id INTO v_matricula, v_company
    FROM academia.matriculas m
   WHERE m.user_id = v_user
   ORDER BY (m.status = 'ativa') DESC, m.created_at DESC
   LIMIT 1;

  IF v_matricula IS NULL THEN
    SELECT count(*), (array_agg(uc.company_id))[1] INTO v_qtd, v_company
      FROM shared.users_companies uc
      JOIN shared.company_entitlements ce
        ON ce.company_id = uc.company_id
       AND ce.product = 'academia'::public.product_name
       AND ce.status IN ('active', 'trialing')
     WHERE uc.user_id = v_user;

    IF v_qtd <> 1 THEN
      RAISE NOTICE 'Liberação Academia: usuário % tem % empresa(s) com Academia ativa — matrícula não criada, nada liberado.',
        v_email, v_qtd;
      RETURN;
    END IF;

    INSERT INTO academia.matriculas (user_id, company_id)
    VALUES (v_user, v_company)
    ON CONFLICT (company_id, user_id) DO UPDATE SET status = 'ativa'
    RETURNING id INTO v_matricula;

    PERFORM academia.log_evento(v_matricula, 'matricula_criada', 'matriculas', v_matricula,
                                jsonb_build_object('motivo', 'liberação pela equipe'));
  ELSE
    -- Matrícula encerrada/pausada não tem jornada: `my_matricula_id()` só
    -- enxerga a ativa, e a trilha carimbada numa inativa não abriria nada.
    UPDATE academia.matriculas SET status = 'ativa'
     WHERE id = v_matricula AND status <> 'ativa';
  END IF;

  -- 2. Etapa ---------------------------------------------------------------------
  UPDATE academia.matriculas
     SET etapa = 'trilha'
   WHERE id = v_matricula
     AND etapa IN ('boas_vindas', 'diagnostico', 'devolutiva');

  -- 3. Trilha aberta -------------------------------------------------------------
  UPDATE academia.matriculas
     SET trilha_aberta_em = COALESCE(trilha_aberta_em, now())
   WHERE id = v_matricula;

  PERFORM academia.log_evento(
    v_matricula, 'trilha_destravada_pela_equipe', 'matriculas', v_matricula,
    jsonb_build_object('motivo', 'liberação de teste — trilha aberta sem a devolutiva',
                       'email', v_email)
  );

  RAISE NOTICE 'Liberação Academia: matrícula % com a trilha aberta (sem devolutiva).', v_matricula;
END $$;
