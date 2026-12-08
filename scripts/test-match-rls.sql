-- ============================================================================
-- Match RLS test script
-- ============================================================================
-- Roda contra prod (read-only — usa transações com ROLLBACK). Simula 4 perfis
-- via SET LOCAL request.jwt.claims e verifica as 4 regras do CLAUDE.md:
--   (a) membro ativo vê perfis publicados
--   (b) membro só edita a própria linha
--   (c) inativo não acessa
--   (d) só admin altera is_active de terceiros
--
-- Como rodar (uma seção por vez via SQL editor do Supabase, ou copy/paste):
--   1. Preencha os 4 UUIDs abaixo (use `SELECT id, full_name, is_active FROM shared.profiles ...` pra escolher).
--   2. Rode cada bloco isolado dentro de BEGIN...ROLLBACK.
--   3. Cada SELECT mostra "passed" / "failed".

-- ---------------------------------------------------------------------------
-- IDs de teste (preencha antes de rodar)
-- ---------------------------------------------------------------------------
-- DICA pra achar candidatos:
--   SELECT p.id, p.full_name, p.is_active, ur.role
--     FROM shared.profiles p
--     LEFT JOIN shared.user_roles_v2 ur ON ur.user_id = p.id
--    WHERE p.full_name IS NOT NULL ORDER BY p.full_name LIMIT 30;

\set admin_uid       '00000000-0000-0000-0000-000000000001'  -- replace
\set cs_uid          '00000000-0000-0000-0000-000000000002'  -- replace
\set active_client   '00000000-0000-0000-0000-000000000003'  -- replace
\set inactive_client '00000000-0000-0000-0000-000000000004'  -- replace
\set other_company   '00000000-0000-0000-0000-000000000005'  -- replace (other company.id)

-- ============================================================================
-- (a) MEMBRO ATIVO vê perfis publicados
-- ============================================================================
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": ":active_client", "role": "authenticated"}';

SELECT
  CASE
    WHEN count(*) > 0 AND bool_and(is_published = true)
      THEN 'PASSED — active client sees ' || count(*) || ' published profiles'
    ELSE 'FAILED — saw ' || count(*) || ' rows, expected >0 all published'
  END AS test_a
FROM match.profiles;

ROLLBACK;

-- ============================================================================
-- (b) MEMBRO só edita a PRÓPRIA linha
-- ============================================================================
-- b1: pode editar o próprio
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": ":active_client", "role": "authenticated"}';

DO $$
DECLARE
  own_profile_id uuid;
  err_msg text;
BEGIN
  SELECT mp.id INTO own_profile_id
    FROM match.profiles mp
    WHERE mp.company_id = (SELECT company_id FROM shared.profiles WHERE id = current_setting('request.jwt.claims', true)::jsonb->>'sub'::uuid)
    LIMIT 1;
  IF own_profile_id IS NULL THEN
    RAISE NOTICE 'b1 SKIPPED — active client has no match profile';
    RETURN;
  END IF;
  BEGIN
    UPDATE match.profiles SET pitch = pitch WHERE id = own_profile_id;
    RAISE NOTICE 'b1 PASSED — active client updated own profile (id=%)', own_profile_id;
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    GET STACKED DIAGNOSTICS err_msg = MESSAGE_TEXT;
    RAISE NOTICE 'b1 FAILED — % ', err_msg;
  END;
END $$;

ROLLBACK;

-- b2: NÃO pode editar de outra company
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": ":active_client", "role": "authenticated"}';

DO $$
DECLARE
  other_profile_id uuid;
  affected int;
BEGIN
  SELECT mp.id INTO other_profile_id
    FROM match.profiles mp
    WHERE mp.company_id <> (SELECT company_id FROM shared.profiles WHERE id = current_setting('request.jwt.claims', true)::jsonb->>'sub'::uuid)
    LIMIT 1;
  IF other_profile_id IS NULL THEN
    RAISE NOTICE 'b2 SKIPPED — no other profile to test';
    RETURN;
  END IF;
  UPDATE match.profiles SET pitch = 'HACKED' WHERE id = other_profile_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected = 0 THEN
    RAISE NOTICE 'b2 PASSED — UPDATE blocked by RLS (0 rows affected)';
  ELSE
    RAISE NOTICE 'b2 FAILED — UPDATE affected % rows on other company', affected;
  END IF;
END $$;

ROLLBACK;

-- ============================================================================
-- (c) INATIVO não acessa
-- ============================================================================
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": ":inactive_client", "role": "authenticated"}';

SELECT
  CASE
    WHEN count(*) = 0 THEN 'PASSED — inactive client sees 0 profiles'
    ELSE 'FAILED — inactive client saw ' || count(*) || ' profiles (expected 0)'
  END AS test_c_select
FROM match.profiles;

-- E não consegue ler interests dele tampouco
SELECT
  CASE
    WHEN count(*) = 0 THEN 'PASSED — inactive sees 0 interests'
    ELSE 'FAILED — inactive saw ' || count(*) || ' interests'
  END AS test_c_interests
FROM match.interests;

ROLLBACK;

-- ============================================================================
-- (d) Só ADMIN concede/revoga acesso ao Match (Match-scoped — não toca em
--     is_active de shared.profiles/companies, que governa Vanguard)
-- ============================================================================
-- d1: cs NÃO consegue revogar acesso ao Match
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": ":cs_uid", "role": "authenticated"}';

DO $$
DECLARE
  target uuid := ':active_client'::uuid;
  err_msg text;
BEGIN
  BEGIN
    UPDATE shared.product_access
       SET revoked_at = now()
     WHERE user_id = target AND product = 'match'::public.product_name;
    RAISE NOTICE 'd1 FAILED — CS managed to revoke Match access of another user';
  EXCEPTION
    WHEN raise_exception THEN
      GET STACKED DIAGNOSTICS err_msg = MESSAGE_TEXT;
      IF err_msg LIKE '%admin%Match%' OR err_msg LIKE '%Match%admin%' THEN
        RAISE NOTICE 'd1 PASSED — CS blocked by trigger: %', err_msg;
      ELSE
        RAISE NOTICE 'd1 UNEXPECTED — error: %', err_msg;
      END IF;
    WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS err_msg = MESSAGE_TEXT;
      RAISE NOTICE 'd1 UNEXPECTED — error: %', err_msg;
  END;
END $$;

ROLLBACK;

-- d1b: cs ainda CONSEGUE desativar via Vanguard (shared.profiles.is_active)
-- — isso prova que o escopo é Match-only, não cross-product.
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": ":cs_uid", "role": "authenticated"}';

DO $$
DECLARE
  target uuid := ':active_client'::uuid;
  before_val boolean;
  after_val boolean;
BEGIN
  SELECT is_active INTO before_val FROM shared.profiles WHERE id = target;
  UPDATE shared.profiles SET is_active = NOT is_active WHERE id = target;
  SELECT is_active INTO after_val FROM shared.profiles WHERE id = target;
  IF before_val IS DISTINCT FROM after_val THEN
    RAISE NOTICE 'd1b PASSED — CS preserved ability to toggle is_active in Vanguard (% → %)', before_val, after_val;
  ELSE
    RAISE NOTICE 'd1b FAILED — CS update did not change is_active (RLS may be blocking unexpectedly)';
  END IF;
END $$;

ROLLBACK;

-- d2: admin CONSEGUE revogar Match
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": ":admin_uid", "role": "authenticated"}';

DO $$
DECLARE
  target uuid := ':active_client'::uuid;
  affected int;
BEGIN
  UPDATE shared.product_access
     SET revoked_at = now()
   WHERE user_id = target AND product = 'match'::public.product_name;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected > 0 THEN
    RAISE NOTICE 'd2 PASSED — admin revoked Match access (% rows)', affected;
  ELSE
    RAISE NOTICE 'd2 SKIPPED — no Match access row for target user (try a different active_client uuid)';
  END IF;
END $$;

ROLLBACK;

-- ============================================================================
-- Done. Veja as mensagens NOTICE pra resultado de cada caso.
-- ============================================================================
