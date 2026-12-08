-- Produtos por empresa em /produtos (Opção A) — nova tabela de relacionamento.
--
-- Em vez de reaproveitar shared.company_members (usada por outros fluxos:
-- sync de equipe vanguard, chat, etc.), este recurso ganha a SUA PRÓPRIA tabela
-- shared.company_products(company_id, user_id, product) como fonte de verdade de
-- "qual produto está disponível em qual empresa para qual usuário".
--
-- O grid de /produtos passa a ser a interseção:
--   grid = produtos do usuário (product_access) ∩ produtos da empresa (company_products).
--
-- Importante: isto é SÓ exibição. Os guards globais de acesso (RLS, portais,
-- useCoreAccess/useMatchAccess, ClientLayout) continuam POR USUÁRIO via
-- product_access. Trocar de empresa nunca tranca o usuário pra fora de um app.

-- ---------------------------------------------------------------------------
-- (1) Tabela. Mesmo grão e mesmas policies/grants de company_members.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "shared"."company_products" (
  "company_id" "uuid" NOT NULL REFERENCES "shared"."companies"("id") ON DELETE CASCADE,
  "user_id"    "uuid" NOT NULL REFERENCES "auth"."users"("id") ON DELETE CASCADE,
  "product"    "public"."product_name" NOT NULL,
  "granted_at" timestamptz NOT NULL DEFAULT now(),
  "granted_by" "uuid" REFERENCES "auth"."users"("id"),
  PRIMARY KEY ("company_id", "user_id", "product")
);

CREATE INDEX IF NOT EXISTS "company_products_user_product_idx"
  ON "shared"."company_products" ("user_id", "product");

ALTER TABLE "shared"."company_products" OWNER TO "postgres";
ALTER TABLE "shared"."company_products" ENABLE ROW LEVEL SECURITY;

-- Cliente lê só as próprias linhas; equipe interna gerencia tudo.
DROP POLICY IF EXISTS "company_products: read own" ON "shared"."company_products";
CREATE POLICY "company_products: read own"
  ON "shared"."company_products"
  FOR SELECT
  USING ("user_id" = "auth"."uid"());

DROP POLICY IF EXISTS "company_products: staff manage" ON "shared"."company_products";
CREATE POLICY "company_products: staff manage"
  ON "shared"."company_products"
  USING ("is_internal_staff"("auth"."uid"()))
  WITH CHECK ("is_internal_staff"("auth"."uid"()));

GRANT SELECT, INSERT, UPDATE, DELETE ON "shared"."company_products" TO "authenticated";
GRANT SELECT, INSERT, UPDATE, DELETE ON "shared"."company_products" TO "service_role";

-- ---------------------------------------------------------------------------
-- (2) Espelho do grant: quando um admin libera um produto em /vanguard/cadastros
--     (grant_product_access → INSERT/UPDATE em shared.product_access), o produto
--     é anexado à EMPRESA PRIMÁRIA do usuário em company_products. Mantém o
--     product_access intacto (entitlement per-user); só adiciona o lado-empresa.
--     Mesmo padrão dos outros triggers dw_* do schema. Revoke (revoked_at != NULL)
--     remove a linha da empresa.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "shared"."dw_product_access_to_company_products"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_company_id uuid;
BEGIN
  SELECT company_id INTO v_company_id FROM shared.profiles WHERE id = NEW.user_id;
  IF v_company_id IS NULL THEN
    RETURN NEW;  -- usuário sem empresa primária: nada a espelhar
  END IF;

  IF NEW.revoked_at IS NULL THEN
    INSERT INTO shared.company_products (company_id, user_id, product, granted_at)
    VALUES (v_company_id, NEW.user_id, NEW.product, COALESCE(NEW.granted_at, now()))
    ON CONFLICT (company_id, user_id, product) DO NOTHING;
  ELSE
    DELETE FROM shared.company_products
     WHERE company_id = v_company_id AND user_id = NEW.user_id AND product = NEW.product;
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION "shared"."dw_product_access_to_company_products"() OWNER TO "postgres";

DROP TRIGGER IF EXISTS "dw_product_access_to_company_products" ON "shared"."product_access";
CREATE TRIGGER "dw_product_access_to_company_products"
  AFTER INSERT OR UPDATE ON "shared"."product_access"
  FOR EACH ROW EXECUTE FUNCTION "shared"."dw_product_access_to_company_products"();

-- ---------------------------------------------------------------------------
-- (2b) Backfill do estado existente. A empresa primária de cada usuário
--      (shared.profiles.company_id) passa a possuir os MESMOS produtos que o
--      usuário tem (relação user_id↔product em shared.product_access ativo) —
--      ou seja, a empresa que o cadastrou herda os acessos do usuário.
--      Idempotente (ON CONFLICT DO NOTHING). Em prod, popula company_products a
--      partir do estado atual; no reset local roda com product_access ainda
--      vazio (no-op) e o trigger + seed preenchem em seguida.
-- ---------------------------------------------------------------------------
INSERT INTO shared.company_products (company_id, user_id, product, granted_at)
SELECT pr.company_id, pa.user_id, pa.product, COALESCE(pa.granted_at, now())
  FROM shared.product_access pa
  JOIN shared.profiles pr ON pr.id = pa.user_id
 WHERE pa.revoked_at IS NULL
   AND pr.company_id IS NOT NULL
ON CONFLICT (company_id, user_id, product) DO NOTHING;

-- ---------------------------------------------------------------------------
-- (3) RPC escopada por empresa — agora lê company_products (RLS-safe: só as
--     linhas do usuário). Espelha get_my_products, mas filtrando por empresa.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."get_company_products"("p_company_id" "uuid")
    RETURNS SETOF "public"."product_name"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT product
  FROM shared.company_products
  WHERE user_id = auth.uid()
    AND company_id = p_company_id;
$$;

ALTER FUNCTION "public"."get_company_products"("p_company_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") IS
  'Returns the current user''s product memberships scoped to one company (shared.company_products). Used only to filter the /produtos grid display; global access guards stay per-user.';

GRANT ALL ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") TO "service_role";

-- ---------------------------------------------------------------------------
-- (4) Cliente precisa enxergar TODAS as empresas das quais é membro (o switcher
--     em useUserCompanies lê company_products e busca as empresas por id). Sem
--     esta policy, a "Clients can view own company" (escopada a
--     profiles.company_id) filtraria toda empresa secundária. Policies
--     permissivas são OR'd; company_products já é RLS-guarded ("read own").
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view member companies" ON "shared"."companies";
CREATE POLICY "Clients can view member companies"
  ON "shared"."companies"
  FOR SELECT
  USING (
    "id" IN (
      SELECT "company_id"
      FROM "shared"."company_products"
      WHERE "user_id" = "auth"."uid"()
    )
  );
