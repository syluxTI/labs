-- Academia — CLIENTETESTADOR@teste.com entra na TRILHA para assistir as aulas.
--
-- Pedido da equipe (2026-09-21): a conta de teste precisa chegar nas aulas sem
-- percorrer boas-vindas → diagnóstico → devolutiva.
--
-- É uma migration de DADOS: ao mergear na `main` roda em PRODUÇÃO.
--
-- Mesmo desenho de 20260921190000 (Luis Henrique, trilha sem devolutiva), e pelo
-- mesmo motivo: o portão da trilha é o carimbo `matriculas.trilha_aberta_em`
-- (20260901230000) — `minha_jornada()` monta as abas a partir DELE. Só três
-- coisas escrevem esse carimbo: `abrir_trilha_se_puder()`, que exige relatório
-- aprovado E devolutiva realizada; `staff_destravar_trilha()`, que exige um
-- `auth.uid()` de staff que migration não tem (e que não tem botão em lugar
-- nenhum da interface — nenhuma chamada em `src/`); e SQL direto, que é isto.
--
-- O painel admin NÃO resolve: `admin_set_etapa` mexe na etapa guardada, e
-- mudá-la para 'trilha' não abre aba nenhuma — o carimbo continuaria NULL.
--
-- CHAVEADO PELO E-MAIL, e não por uuid. É a diferença para as migrations do
-- Luis Henrique, que usam uuid porque havia três "Luis Henrique" em `profiles`
-- — ambiguidade de NOME. Aqui o identificador que a equipe deu é o e-mail, que
-- é único em `auth.users`, e é dele que o uuid é derivado. Inventar um uuid
-- fixo aqui seria chutar.
--
-- O QUE FAZ:
--   1. Garante a matrícula (cria só se a pessoa estiver em EXATAMENTE uma
--      empresa com Academia ativa — mais de uma seria escolher por ela).
--   2. `trilha_aberta_em` — o mesmo carimbo de `staff_destravar_trilha()`. Abre
--      as abas Trilha e Suporte e faz `etapa_efetiva` valer 'trilha'.
--      Monotônico: nada no sistema o devolve a NULL, e um carimbo que já existe
--      é preservado.
--   3. `etapa` → 'trilha', para a etapa guardada (a que o painel admin mostra)
--      não seguir dizendo 'diagnostico'/'devolutiva' e contradizer a tela.
--
-- O QUE NÃO FAZ, de propósito:
--   • NÃO fabrica reunião de devolutiva. A conversa não aconteceu e o banco
--     segue dizendo isso: `devolutiva_realizada()` continua false. Nada disso
--     trava a trilha — quem manda é o carimbo. (20260915190000 forjava uma
--     reunião `completed`; é justamente o que não se quer repetir.)
--   • NÃO concede entitlement a empresa nenhuma. Se a conta não tiver acesso à
--     Academia, o lugar de liberar é o painel (Liberar acesso), não uma
--     migration — e o bloco avisa no log em vez de fazer por conta própria.
--   • NÃO toca no diagnóstico nem no relatório.
--
-- AULAS: não existe liberação por aluno. Com a trilha aberta vale a regra do
-- curso — a primeira aula abre, e as seguintes conforme ele conclui as
-- anteriores e passa nas provas (`is_aula_unlocked`, `modulo_liberado`).
--
-- Re-executável: tudo é COALESCE/ON CONFLICT. No banco local, onde a conta não
-- existe, o bloco não faz nada e diz por quê.

DO $$
DECLARE
  v_email     constant text := 'clientetestador@teste.com';
  v_user      uuid;
  v_matricula uuid;
  v_company   uuid;
  v_qtd       int;
  v_etapa     text;
  v_carimbo   timestamptz;
BEGIN
  SELECT u.id INTO v_user
    FROM auth.users u
   WHERE lower(u.email) = v_email
   ORDER BY u.created_at
   LIMIT 1;

  IF v_user IS NULL THEN
    RAISE NOTICE 'Trilha CLIENTETESTADOR: nenhum usuário com e-mail % neste banco — nada a fazer.', v_email;
    RETURN;
  END IF;

  -- Sem acesso ao produto, abrir a trilha não adianta: `has_access()` fecha a
  -- Academia inteira antes de qualquer aba. Avisa e segue — o carimbo continua
  -- correto para quando a equipe liberar o acesso no painel.
  IF NOT academia.has_access(v_user) THEN
    RAISE NOTICE 'Trilha CLIENTETESTADOR: usuário % NÃO tem acesso à Academia (entitlement/role). Libere o acesso no painel; a trilha já fica carimbada.', v_user;
  END IF;

  -- 1. Matrícula ---------------------------------------------------------------
  SELECT m.id, m.company_id, m.etapa::text, m.trilha_aberta_em
    INTO v_matricula, v_company, v_etapa, v_carimbo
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
      RAISE NOTICE 'Trilha CLIENTETESTADOR: usuário % está em % empresa(s) com Academia ativa — matrícula não criada, nada liberado.',
        v_user, v_qtd;
      RETURN;
    END IF;

    INSERT INTO academia.matriculas (user_id, company_id)
    VALUES (v_user, v_company)
    ON CONFLICT (company_id, user_id) DO UPDATE SET status = 'ativa'
    RETURNING id INTO v_matricula;

    PERFORM academia.log_evento(v_matricula, 'matricula_criada', 'matriculas', v_matricula,
                                jsonb_build_object('motivo', 'conta de teste liberada para a trilha'));
  END IF;

  IF v_carimbo IS NOT NULL THEN
    RAISE NOTICE 'Trilha CLIENTETESTADOR: matrícula % já tinha a trilha aberta desde % — o carimbo é preservado.',
      v_matricula, v_carimbo;
  END IF;

  -- 2. Abre a trilha -----------------------------------------------------------
  UPDATE academia.matriculas
     SET status           = 'ativa',
         trilha_aberta_em = COALESCE(trilha_aberta_em, now()),
         etapa            = CASE
                              WHEN etapa IN ('boas_vindas', 'diagnostico', 'devolutiva')
                                THEN 'trilha'::academia.etapa
                              ELSE etapa
                            END
   WHERE id = v_matricula;

  PERFORM academia.log_evento(
    v_matricula, 'trilha_destravada_pela_equipe', 'matriculas', v_matricula,
    jsonb_build_object('motivo', 'conta de teste liberada para assistir as aulas (pedido da equipe, 2026-09-21)',
                       'email', v_email,
                       'etapa_anterior', v_etapa)
  );

  RAISE NOTICE 'Trilha CLIENTETESTADOR: matrícula % liberada (etapa anterior: %).',
    v_matricula, COALESCE(v_etapa, 'sem matrícula antes');
END $$;
