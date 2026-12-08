-- Cleanup of production-only test data. Some tables referenced below
-- (company_products, diagnostic_block_scores, etc.) were created
-- out-of-band on production and aren't in migration history, so each
-- DELETE is wrapped in a `to_regclass` guard so a fresh local stack
-- (where those tables may not exist yet) doesn't blow up on apply.
DO $$
DECLARE
  test_company_lovable constant uuid := 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  test_company_cliente constant uuid := '18368327-0250-4ec9-9520-8b36a956f3ee';
  test_user_cliente    constant uuid := '1ee25e5a-cac9-4728-bffc-5897d3acd655';
BEGIN
  -- ── Empresa Teste Lovable ──
  IF to_regclass('public.diagnostic_answers') IS NOT NULL THEN
    DELETE FROM diagnostic_answers WHERE session_id IN (
      SELECT id FROM diagnostic_sessions WHERE company_id = test_company_lovable
    );
  END IF;
  IF to_regclass('public.diagnostic_block_scores') IS NOT NULL THEN
    DELETE FROM diagnostic_block_scores WHERE session_id IN (
      SELECT id FROM diagnostic_sessions WHERE company_id = test_company_lovable
    );
  END IF;
  IF to_regclass('public.diagnostic_sessions') IS NOT NULL THEN
    DELETE FROM diagnostic_sessions WHERE company_id = test_company_lovable;
  END IF;
  IF to_regclass('public.consulting_sessions') IS NOT NULL THEN
    DELETE FROM consulting_sessions WHERE company_id = test_company_lovable;
  END IF;
  IF to_regclass('public.company_products') IS NOT NULL THEN
    DELETE FROM company_products WHERE company_id = test_company_lovable;
  END IF;
  IF to_regclass('public.company_timeline_events') IS NOT NULL THEN
    DELETE FROM company_timeline_events WHERE company_id = test_company_lovable;
  END IF;
  IF to_regclass('public.companies') IS NOT NULL THEN
    DELETE FROM companies WHERE id = test_company_lovable;
  END IF;

  -- ── Empresa Cliente Teste + conta cliente.teste@vanguard.com.br ──
  IF to_regclass('public.diagnostic_answers') IS NOT NULL THEN
    DELETE FROM diagnostic_answers WHERE session_id IN (
      SELECT id FROM diagnostic_sessions WHERE company_id = test_company_cliente
    );
  END IF;
  IF to_regclass('public.diagnostic_block_scores') IS NOT NULL THEN
    DELETE FROM diagnostic_block_scores WHERE session_id IN (
      SELECT id FROM diagnostic_sessions WHERE company_id = test_company_cliente
    );
  END IF;
  IF to_regclass('public.diagnostic_sessions') IS NOT NULL THEN
    DELETE FROM diagnostic_sessions WHERE company_id = test_company_cliente;
  END IF;
  IF to_regclass('public.consulting_sessions') IS NOT NULL THEN
    DELETE FROM consulting_sessions WHERE company_id = test_company_cliente;
  END IF;
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    DELETE FROM user_roles WHERE user_id = test_user_cliente;
  END IF;
  IF to_regclass('public.user_onboarding') IS NOT NULL THEN
    DELETE FROM user_onboarding WHERE user_id = test_user_cliente;
  END IF;
  IF to_regclass('public.company_team_members') IS NOT NULL THEN
    DELETE FROM company_team_members WHERE user_id = test_user_cliente;
  END IF;
  IF to_regclass('public.company_assignments') IS NOT NULL THEN
    DELETE FROM company_assignments WHERE user_id = test_user_cliente;
  END IF;
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DELETE FROM profiles WHERE id = test_user_cliente;
  END IF;
  IF to_regclass('public.companies') IS NOT NULL THEN
    DELETE FROM companies WHERE id = test_company_cliente;
  END IF;
END $$;
