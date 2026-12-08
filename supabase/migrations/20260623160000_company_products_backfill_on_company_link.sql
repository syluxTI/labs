-- Fix: company_products não era populado quando o produto é concedido ANTES de o
-- usuário ter empresa primária (vínculo posterior).
--
-- O trigger dw_product_access_to_company_products (em shared.product_access) lê
-- shared.profiles.company_id NO MOMENTO do grant; se estiver NULL, faz no-op. Como
-- não havia nada disparando ao SETAR company_id depois, a empresa primária nunca
-- herdava os produtos que o usuário já tinha -> /produtos abria sem os cards.
--
-- Correção: trigger espelho no lado do profiles. Quando company_id é definido ou
-- alterado, faz o backfill de company_products a partir do product_access ATIVO do
-- usuário. Aditivo e idempotente (ON CONFLICT DO NOTHING); não remove linhas (evita
-- mexer em vínculos de empresa secundária inseridos por outros fluxos).
-- Junto com o trigger existente, cobre as duas ordens: grant→vínculo e vínculo→grant.

CREATE OR REPLACE FUNCTION "shared"."dw_profile_company_to_company_products"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  -- só age quando há empresa primária e ela é nova/alterada
  IF NEW.company_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id THEN
    RETURN NEW;
  END IF;

  INSERT INTO shared.company_products (company_id, user_id, product, granted_at)
  SELECT NEW.company_id, pa.user_id, pa.product, COALESCE(pa.granted_at, now())
    FROM shared.product_access pa
   WHERE pa.user_id = NEW.id
     AND pa.revoked_at IS NULL
  ON CONFLICT (company_id, user_id, product) DO NOTHING;

  RETURN NEW;
END;
$$;

ALTER FUNCTION "shared"."dw_profile_company_to_company_products"() OWNER TO "postgres";

DROP TRIGGER IF EXISTS "dw_profile_company_to_company_products" ON "shared"."profiles";
CREATE TRIGGER "dw_profile_company_to_company_products"
  AFTER INSERT OR UPDATE OF "company_id" ON "shared"."profiles"
  FOR EACH ROW EXECUTE FUNCTION "shared"."dw_profile_company_to_company_products"();

-- Backfill do estado existente: toda empresa primária herda os produtos ativos do
-- seu usuário que ainda não estejam espelhados. Idempotente.
INSERT INTO shared.company_products (company_id, user_id, product, granted_at)
SELECT pr.company_id, pa.user_id, pa.product, COALESCE(pa.granted_at, now())
  FROM shared.product_access pa
  JOIN shared.profiles pr ON pr.id = pa.user_id
 WHERE pa.revoked_at IS NULL
   AND pr.company_id IS NOT NULL
ON CONFLICT (company_id, user_id, product) DO NOTHING;
