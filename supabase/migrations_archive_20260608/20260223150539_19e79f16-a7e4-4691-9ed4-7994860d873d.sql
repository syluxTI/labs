-- Test client seed for cliente.teste@vanguard.com.br. All inserts that
-- depend on the auth user are gated on `auth.users` containing the row,
-- so a fresh local Supabase stack (without prod users) skips them
-- gracefully. Production behavior is unchanged.

DO $$
DECLARE
  test_user_id constant uuid := '1ee25e5a-cac9-4728-bffc-5897d3acd655';
  test_company_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  test_session_id constant uuid := 'd0000000-0000-0000-0000-000000000001';
  test_diagnostic_id constant uuid := 'a0000000-0000-0000-0000-000000000001';
  user_exists boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = test_user_id) INTO user_exists;
  IF NOT user_exists THEN
    RAISE NOTICE 'Skipping cliente.teste seed: auth.users row % not present (local stack).', test_user_id;
    RETURN;
  END IF;

  INSERT INTO public.profiles (id, email, full_name)
  VALUES (test_user_id, 'cliente.teste@vanguard.com.br', 'Cliente Teste')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.companies (id, name, trading_name, journey_status, is_active)
  VALUES (test_company_id, 'Empresa Cliente Teste', 'Empresa Cliente Teste', 'active', true)
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.profiles SET company_id = test_company_id WHERE id = test_user_id;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (test_user_id, 'client')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.user_onboarding (user_id, boas_vindas_completed, sobre_programa_completed, palavras_ceo_completed, modo_trabalho_completed, completed_at)
  VALUES (test_user_id, true, true, true, true, now())
  ON CONFLICT DO NOTHING;

  INSERT INTO public.diagnostic_sessions (id, company_id, diagnostic_id, respondent_id, status, started_at, completed_at, reviewed_at, overall_score, maturity_level, current_question_index)
  VALUES (
    test_session_id,
    test_company_id,
    test_diagnostic_id,
    test_user_id,
    'reviewed',
    now() - interval '1 day',
    now(),
    now(),
    62.5,
    'gerenciado',
    0
  )
  ON CONFLICT (id) DO NOTHING;
END $$;