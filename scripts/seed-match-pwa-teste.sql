-- Usuários de teste do PWA do Match (/m) — banco LOCAL.
--
-- Cria empresas fictícias, cada uma com um usuário (e-mail + senha):
--   A e B — Match liberado e perfil publicado (dar match, conversar);
--   C     — Match liberado, SEM perfil (testa o primeiro acesso guiado);
--   D     — SEM o Match, só Vanguard (testa a tela de acesso bloqueado).
-- Os contatos são fictícios (@example.invalid, sem WhatsApp), então nenhum aviso de match chega a uma
-- pessoa real mesmo com o banco de dev populado com dados de produção.
-- Idempotente.
--
--   pwa.teste.a@example.invalid / Teste1234!  →  "PWA Teste A"
--   pwa.teste.b@example.invalid / Teste1234!  →  "PWA Teste B"
--   pwa.teste.c@example.invalid / Teste1234!  →  "PWA Teste C" (sem perfil)
--   pwa.teste.d@example.invalid / Teste1234!  →  "PWA Teste D" (sem Match)
--
-- Uso:
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/seed-match-pwa-teste.sql
--
-- PRODUÇÃO: bloqueado (mesmo guarda do seed-core-lider-teste.sql).

DO $$
DECLARE
  r record;
  v_user uuid;
  v_company uuid;
BEGIN
  IF (SELECT count(*) FROM auth.users) > 5000 THEN
    RAISE EXCEPTION 'Parece produção. Abortando.';
  END IF;

  FOR r IN
    SELECT * FROM (VALUES
      ('a', 'PWA Teste A', 'Consultoria de gestão para pequenas empresas.', 'a1a1a1a1-0000-4000-8000-00000000000a'::uuid, 'match', true),
      ('b', 'PWA Teste B', 'Distribuidora de alimentos e bebidas em Brasília.', 'b1b1b1b1-0000-4000-8000-00000000000b'::uuid, 'match', true),
      ('c', 'PWA Teste C', NULL, 'c1c1c1c1-0000-4000-8000-00000000000c'::uuid, 'match', false),
      ('d', 'PWA Teste D', NULL, 'd1d1d1d1-0000-4000-8000-00000000000d'::uuid, 'vanguard', false)
    ) AS t(k, nome, pitch, company_id, produto, com_perfil)
  LOOP
    v_company := r.company_id;

    INSERT INTO shared.companies (id, name, trading_name, segment, is_active, journey_status, source)
    VALUES (v_company, r.nome, r.nome, 'Teste', true, 'active', 'match_pwa_teste')
    ON CONFLICT (id) DO NOTHING;

    SELECT id INTO v_user FROM auth.users WHERE email = format('pwa.teste.%s@example.invalid', r.k);
    IF v_user IS NULL THEN
      v_user := gen_random_uuid();
      INSERT INTO auth.users (
        id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
        created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
        confirmation_token, recovery_token, email_change_token_new,
        email_change_token_current, phone_change_token, reauthentication_token, email_change
      ) VALUES (
        v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        format('pwa.teste.%s@example.invalid', r.k),
        extensions.crypt('Teste1234!', extensions.gen_salt('bf')), now(), now(), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('full_name', 'Usuário ' || r.nome),
        '', '', '', '', '', '', ''
      );
      INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
      VALUES (gen_random_uuid(), v_user, v_user::text, 'email',
              jsonb_build_object('sub', v_user::text, 'email', format('pwa.teste.%s@example.invalid', r.k), 'email_verified', true),
              now(), now(), now());
    END IF;

    INSERT INTO shared.profiles (id, email, full_name, is_active)
    VALUES (v_user, format('pwa.teste.%s@example.invalid', r.k), 'Usuário ' || r.nome, true)
    ON CONFLICT (id) DO UPDATE SET is_active = true;

    INSERT INTO shared.users_companies (company_id, user_id)
    VALUES (v_company, v_user)
    ON CONFLICT (company_id, user_id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM shared.company_entitlements WHERE company_id = v_company AND product = r.produto::public.product_name) THEN
      INSERT INTO shared.company_entitlements (company_id, product, plan_id, status)
      SELECT v_company, r.produto::public.product_name, pp.id, 'active'
        FROM shared.product_plans pp
       WHERE pp.product = r.produto::public.product_name
       ORDER BY pp.id
       LIMIT 1;
    END IF;

    IF r.com_perfil THEN
      INSERT INTO match.profiles (company_id, display_name, pitch, email_contact, is_published)
      VALUES (v_company, r.nome, r.pitch, format('pwa.teste.%s@example.invalid', r.k), true)
      ON CONFLICT (company_id) DO NOTHING;
    END IF;
  END LOOP;

  RAISE NOTICE 'Usuários de teste do PWA do Match prontos.';
END $$;

-- Limpeza:
-- DELETE FROM shared.companies WHERE source = 'match_pwa_teste';  -- cascata no match
-- DELETE FROM auth.users WHERE email LIKE 'pwa.teste.%@example.invalid';
