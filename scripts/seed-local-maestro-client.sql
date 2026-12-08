-- Cliente de teste do Maestro no banco LOCAL.
--
-- Cria (ou reaproveita) um usuário pago com empresa + produto, destrava todos
-- os módulos e ferramentas, e pula o onboarding obrigatório — que é o que
-- deixa as atividades bloqueadas num banco recém-resetado.
--
-- Uso:
--   docker exec -i $(docker ps --format '{{.Names}}' | grep supabase_db) \
--     psql -U postgres -d postgres -f - < scripts/seed-local-maestro-client.sql
--
-- Login: cliente.teste@local.dev / senha: teste1234
--
-- NUNCA rodar contra produção. Isto grava senha conhecida e concede assinatura
-- paga — é exclusivo do stack local em Docker.

\set ON_ERROR_STOP on

DO $$
DECLARE
  v_user_id    uuid;
  v_company_id uuid;
  v_product_id uuid;
  v_plan_id    uuid;
  v_email      text := 'cliente.teste@local.dev';
  v_modules    int[];
  v_tools      int[];
BEGIN
  -- Guarda-chuva: só roda em banco local. A prod tem muito mais usuários.
  IF (SELECT count(*) FROM auth.users) > 200 THEN
    RAISE EXCEPTION 'Parece produção (% usuários). Abortando.', (SELECT count(*) FROM auth.users);
  END IF;

  /* ── 1. Usuário ──────────────────────────────────────────────────── */
  SELECT id INTO v_user_id FROM auth.users WHERE email = v_email;

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      -- O GoTrue lê estas colunas como string e quebra com NULL: o login
      -- devolve 500 "Database error querying schema". Inserir direto em
      -- auth.users exige preenchê-las com ''.
      confirmation_token, recovery_token, email_change_token_new,
      email_change_token_current, phone_change_token, reauthentication_token,
      email_change
    ) VALUES (
      v_user_id, '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated', v_email,
      -- bcrypt de 'teste1234'
      crypt('teste1234', gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Cliente Teste"}'::jsonb,
      '', '', '', '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, provider, identity_data,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_user_id, v_user_id::text, 'email',
      jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true),
      now(), now(), now()
    );
    RAISE NOTICE 'auth.users criado: %', v_user_id;
  ELSE
    -- Reset de senha, para o script ser reexecutável sem surpresa.
    UPDATE auth.users
       SET encrypted_password = crypt('teste1234', gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           -- Repara linhas criadas por versões anteriores deste script, que
           -- deixavam os tokens NULL e quebravam o login com 500.
           confirmation_token          = coalesce(confirmation_token, ''),
           recovery_token              = coalesce(recovery_token, ''),
           email_change_token_new      = coalesce(email_change_token_new, ''),
           email_change_token_current  = coalesce(email_change_token_current, ''),
           phone_change_token          = coalesce(phone_change_token, ''),
           reauthentication_token      = coalesce(reauthentication_token, ''),
           email_change                = coalesce(email_change, '')
     WHERE id = v_user_id;
    RAISE NOTICE 'auth.users reaproveitado: %', v_user_id;
  END IF;

  /* ── 2. Empresa ──────────────────────────────────────────────────── */
  SELECT id INTO v_company_id FROM shared.companies WHERE name = 'Empresa Teste Local';
  IF v_company_id IS NULL THEN
    v_company_id := gen_random_uuid();
    INSERT INTO shared.companies (id, name, journey_status, created_at, updated_at)
    VALUES (v_company_id, 'Empresa Teste Local', 'active', now(), now());
  END IF;

  /* ── 3. Perfil (identidade que o Maestro lê) ─────────────────────── */
  INSERT INTO shared.profiles (id, email, full_name, company_id, created_at, updated_at, is_active_core)
  VALUES (v_user_id, v_email, 'Cliente Teste', v_company_id, now(), now(), false)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        company_id = EXCLUDED.company_id;

  /* ── 4. Papel de client no Maestro ───────────────────────────────── */
  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'maestro', 'client')
  ON CONFLICT DO NOTHING;

  /* ── 5. Assinatura paga → cohort 'paid' ──────────────────────────── */
  -- Cohort paid é o caminho interessante para o BRL-340: tem escopo por
  -- produto (o skip é por alvo) e 3 tentativas por atividade.
  INSERT INTO maestro.paid_subscriptions (user_id, granted_at, notes)
  VALUES (v_user_id, now(), 'seed local BRL-340')
  ON CONFLICT (user_id) DO NOTHING;

  /* ── 5b. Assinatura viva (exigida pelo trigger de limite) ────────── */
  -- maestro.paid_subscriptions define o COHORT; maestro.subscriptions é o que
  -- o tg_enforce_product_limit exige para deixar criar produto. São tabelas
  -- diferentes e as duas são necessárias.
  SELECT id INTO v_plan_id FROM maestro.plans ORDER BY max_products NULLS LAST LIMIT 1;
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Nenhum plano em maestro.plans — rode npm run supabase:reset';
  END IF;

  INSERT INTO maestro.subscriptions (user_id, plan_id, status, notes)
  SELECT v_user_id, v_plan_id, 'active', 'seed local BRL-340'
  WHERE NOT EXISTS (
    SELECT 1 FROM maestro.subscriptions
     WHERE user_id = v_user_id AND status IN ('active','past_due')
  );

  /* ── 6. Vínculo empresa↔produto maestro ──────────────────────────── */
  INSERT INTO shared.company_products (company_id, user_id, product)
  VALUES (v_company_id, v_user_id, 'maestro')
  ON CONFLICT DO NOTHING;

  /* ── 7. Produto do Maestro (alvo do escopo das atividades) ───────── */
  SELECT id INTO v_product_id
    FROM maestro.products WHERE user_id = v_user_id AND is_primary;
  IF v_product_id IS NULL THEN
    v_product_id := gen_random_uuid();
    INSERT INTO maestro.products (id, user_id, name, is_primary, company_id, created_at, updated_at)
    VALUES (v_product_id, v_user_id, 'Produto Teste', true, v_company_id, now(), now());
  END IF;

  /* ── 8. Destrava TODOS os módulos e ferramentas ──────────────────── */
  -- program_state é GLOBAL (uma linha só), não por usuário. unlocked_modules
  -- guarda posições LINEARES (dia 1 bloco 1 = 1, e assim por diante), não ids
  -- de bloco — por isso a régua generosa de 1..200.
  SELECT array_agg(g) INTO v_modules FROM generate_series(1, 200) g;
  SELECT array_agg(g) INTO v_tools   FROM generate_series(1, 50)  g;

  IF EXISTS (SELECT 1 FROM maestro.program_state) THEN
    UPDATE maestro.program_state
       SET unlocked_modules = v_modules,
           unlocked_tools    = v_tools,
           updated_at        = now();
  ELSE
    INSERT INTO maestro.program_state (id, unlocked_modules, unlocked_tools, updated_at)
    VALUES (gen_random_uuid(), v_modules, v_tools, now());
  END IF;

  /* ── 9. Onboarding concluído ─────────────────────────────────────── */
  -- Sem isto, useMustCompleteSetup redireciona todo usuário PAGO para
  -- /maestro/onboarding e nenhuma atividade abre.
  INSERT INTO maestro.activity_submissions (
    user_id, activity_key, day, bloco_id, input, output, status, company_id, product_id
  )
  SELECT v_user_id, 'onboarding-maestro', 1, 1,
         '{"maestro_expectations":"testar o fluxo","main_pain_points":"seed local"}'::jsonb,
         '{"ok":true}'::jsonb, 'completed', v_company_id, v_product_id
  WHERE NOT EXISTS (
    SELECT 1 FROM maestro.activity_submissions
     WHERE user_id = v_user_id AND activity_key = 'onboarding-maestro'
  );

  RAISE NOTICE '─────────────────────────────────────────';
  RAISE NOTICE 'Pronto. Login: % / teste1234', v_email;
  RAISE NOTICE 'user_id=%  company_id=%  product_id=%', v_user_id, v_company_id, v_product_id;
  RAISE NOTICE '─────────────────────────────────────────';
END $$;
