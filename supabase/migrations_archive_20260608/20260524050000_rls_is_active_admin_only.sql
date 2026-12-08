-- ============================================================================
-- Match RLS: revogar/conceder acesso ao produto Match só pode ser feito por
-- 'admin' (escopo MATCH apenas — não toca em is_active de Vanguard / outros).
-- ============================================================================
--
-- CLAUDE.md "Regras de RLS":
--   "Apenas `admin` altera `is_active` de terceiros e acessa funções
--    administrativas."
--
-- Interpretação Match-scoped (preserva Vanguard intacto):
--   "Acesso ao Match" = ter um row em `shared.product_access` com
--    `product = 'match'` e `revoked_at IS NULL`. Restringir o INSERT/UPDATE/
--    DELETE dessas linhas a admin equivale a "apenas admin desativa membro
--    do Match", sem afetar `shared.profiles.is_active` (que continua
--    governando Vanguard / Core / outros produtos).
--
-- Triggers em vez de policy porque a regra é por COLUNA/VALOR (product='match'),
-- não por linha inteira — policies RLS não cobrem isso facilmente. Os triggers
-- delegam pra `public.has_role(auth.uid(), 'admin')` e fazem bypass quando
-- `auth.uid() IS NULL` (service_role / edge functions).
--
-- Tabelas afetadas:
--   - shared.product_access      (source of truth pro get_my_products RPC)
--   - shared.user_entitlements   (mirror downstream)
--   - shared.company_entitlements (mirror downstream)
-- Os 3 triggers só atuam quando a linha tocada é product='match'. Linhas de
-- vanguard/maestro/core/atlas passam direto sem checagem extra.

BEGIN;

-- ---------------------------------------------------------------------------
-- Helper: a operação está mexendo no produto Match?
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.is_match_access_change(
  _new_product public.product_name,
  _old_product public.product_name
) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE
AS $$
  SELECT 'match'::public.product_name IN (
    COALESCE(_new_product, 'vanguard'::public.product_name),
    COALESCE(_old_product, 'vanguard'::public.product_name)
  );
$$;

-- ---------------------------------------------------------------------------
-- Helper: o caller pode mexer no Match? (admin OR service_role)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.assert_admin_can_change_match()
RETURNS VOID
LANGUAGE plpgsql STABLE
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;  -- service_role / cron / edge function
  END IF;
  IF public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'Only admin can grant or revoke Match product access';
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. shared.product_access
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.enforce_match_access_admin_only_pa()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF NOT shared.is_match_access_change(
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.product END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.product END
  ) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  PERFORM shared.assert_admin_can_change_match();
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_match_access_admin_only_pa ON shared.product_access;
CREATE TRIGGER trg_match_access_admin_only_pa
  BEFORE INSERT OR UPDATE OR DELETE ON shared.product_access
  FOR EACH ROW EXECUTE FUNCTION shared.enforce_match_access_admin_only_pa();

-- ---------------------------------------------------------------------------
-- 2. shared.user_entitlements
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.enforce_match_access_admin_only_ue()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF NOT shared.is_match_access_change(
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.product END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.product END
  ) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  PERFORM shared.assert_admin_can_change_match();
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_match_access_admin_only_ue ON shared.user_entitlements;
CREATE TRIGGER trg_match_access_admin_only_ue
  BEFORE INSERT OR UPDATE OR DELETE ON shared.user_entitlements
  FOR EACH ROW EXECUTE FUNCTION shared.enforce_match_access_admin_only_ue();

-- ---------------------------------------------------------------------------
-- 3. shared.company_entitlements
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION shared.enforce_match_access_admin_only_ce()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF NOT shared.is_match_access_change(
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.product END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.product END
  ) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  PERFORM shared.assert_admin_can_change_match();
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_match_access_admin_only_ce ON shared.company_entitlements;
CREATE TRIGGER trg_match_access_admin_only_ce
  BEFORE INSERT OR UPDATE OR DELETE ON shared.company_entitlements
  FOR EACH ROW EXECUTE FUNCTION shared.enforce_match_access_admin_only_ce();

COMMIT;
