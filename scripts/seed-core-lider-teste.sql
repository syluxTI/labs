-- Líder de teste do CORE.
--
-- Reproduz o que core-promote-leader-to-platform grava ao promover um líder:
--   1. auth.users + auth.identities  — login por e-mail e senha;
--   2. shared.profiles               — perfil;
--   3. shared.users_companies        — vínculo à empresa do engagement (é por
--                                      ele que o líder herda o CORE via
--                                      get_my_products);
--   4. core.engagement_participants  — líder ativo do engagement, com pilar.
-- Idempotente: rodar de novo com o mesmo e-mail só reativa/atualiza.
--
-- Uso (banco LOCAL):
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/seed-core-lider-teste.sql
-- Também roda colado no SQL Editor do Supabase (não usa meta-comandos do psql).
--
-- Ajuste os parâmetros no início do bloco. O ciclo do engagement não é
-- alterado: se ele ainda não chegou na Execução Guiada, a linha aparece na
-- sidebar com cadeado.
--
-- PRODUÇÃO: bloqueado por padrão (v_permitir_producao). O usuário criado tem
-- senha conhecida e, pelo vínculo à empresa, enxerga os dados do cliente.
-- Prefira o fluxo real (Execução Guiada → convidar líder definitivo, com um
-- e-mail seu) e, se usar este script lá, remova o usuário ao terminar
-- (bloco de limpeza no fim do arquivo).

DO $$
DECLARE
  -- Parâmetros ---------------------------------------------------------------
  v_email             text   := 'lider.teste@local.dev';
  v_senha             text   := 'teste1234';
  v_nome              text   := 'Líder Teste';
  -- Nome (ou parte) da empresa do engagement. NULL = engagement mais recente
  -- com ciclo ativo.
  v_empresa           text   := NULL;
  -- gestao | pessoas | operacao | receita
  v_pilares           text[] := ARRAY['receita'];
  v_permitir_producao boolean := false;
  -----------------------------------------------------------------------------
  v_user_id       uuid;
  v_engagement_id uuid;
  v_company_id    uuid;
  v_company_name  text;
  v_fase          text;
BEGIN
  -- Guarda-chuva: a prod tem muito mais usuários que o stack local.
  IF NOT v_permitir_producao AND (SELECT count(*) FROM auth.users) > 200 THEN
    RAISE EXCEPTION 'Parece produção (% usuários). Abortando; veja v_permitir_producao.',
      (SELECT count(*) FROM auth.users);
  END IF;

  /* ── Engagement ───────────────────────────────────────────────────────── */
  SELECT e.id, e.company_id, c.name, cy.current_fase
    INTO v_engagement_id, v_company_id, v_company_name, v_fase
  FROM core.engagements e
  JOIN shared.companies c  ON c.id = e.company_id
  JOIN core.cycles cy      ON cy.engagement_id = e.id AND cy.status = 'active'
  WHERE v_empresa IS NULL OR c.name ILIKE '%' || v_empresa || '%'
  ORDER BY e.created_at DESC
  LIMIT 1;

  IF v_engagement_id IS NULL THEN
    RAISE EXCEPTION 'Nenhum engagement CORE com ciclo ativo para a empresa "%".', coalesce(v_empresa, '(qualquer)');
  END IF;

  /* ── 1. Usuário ───────────────────────────────────────────────────────── */
  SELECT id INTO v_user_id FROM auth.users WHERE lower(email) = lower(v_email);

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      -- O GoTrue lê estas colunas como string e quebra com NULL: o login
      -- devolve 500 "Database error querying schema".
      confirmation_token, recovery_token, email_change_token_new,
      email_change_token_current, phone_change_token, reauthentication_token,
      email_change
    ) VALUES (
      v_user_id, '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated', lower(v_email),
      extensions.crypt(v_senha, extensions.gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_nome, 'invited_for', 'core',
                         'engagement_id', v_engagement_id, 'pilar_responsavel', v_pilares),
      '', '', '', '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, provider, identity_data,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_user_id, v_user_id::text, 'email',
      jsonb_build_object('sub', v_user_id::text, 'email', lower(v_email), 'email_verified', true),
      now(), now(), now()
    );
  ELSE
    UPDATE auth.users
       SET encrypted_password = extensions.crypt(v_senha, extensions.gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           updated_at = now()
     WHERE id = v_user_id;
  END IF;

  /* ── 2. Perfil ────────────────────────────────────────────────────────── */
  INSERT INTO shared.profiles (id, email, full_name)
  VALUES (v_user_id, lower(v_email), v_nome)
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;

  /* ── 3. Vínculo à empresa (acesso ao CORE) ────────────────────────────── */
  INSERT INTO shared.users_companies (company_id, user_id)
  VALUES (v_company_id, v_user_id)
  ON CONFLICT (company_id, user_id) DO NOTHING;

  /* ── 4. Líder ativo do engagement ─────────────────────────────────────── */
  INSERT INTO core.engagement_participants (engagement_id, user_id, pilar_responsavel, cargo, active, removed_at)
  VALUES (v_engagement_id, v_user_id, v_pilares, 'Líder de teste', true, NULL)
  ON CONFLICT (engagement_id, user_id) DO UPDATE
    SET active = true, removed_at = NULL, pilar_responsavel = EXCLUDED.pilar_responsavel;

  RAISE NOTICE 'Líder de teste pronto: % / % — empresa "%", engagement %, fase atual %.',
    lower(v_email), v_senha, v_company_name, v_engagement_id, v_fase;
END $$;

-- Limpeza (descomente e ajuste o e-mail para remover o líder de teste):
--
-- DO $$
-- DECLARE v_user_id uuid := (SELECT id FROM auth.users WHERE lower(email) = 'lider.teste@local.dev');
-- BEGIN
--   DELETE FROM core.engagement_participants WHERE user_id = v_user_id;
--   DELETE FROM shared.users_companies       WHERE user_id = v_user_id;
--   DELETE FROM shared.profiles              WHERE id = v_user_id;
--   DELETE FROM auth.users                   WHERE id = v_user_id;  -- auth.identities cai em cascata
-- END $$;
