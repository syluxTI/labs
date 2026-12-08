-- Modelo correto de "produtos por empresa" (BRL-127): o acesso de qualquer
-- usuário ATRAVÉS de uma empresa C = o product_access do DONO de C, calculado
-- dinamicamente. Substitui a abordagem anterior (espelho por-membro em
-- company_products + cleanup-on-change da migração 20260623180000, removida).
--
-- Decisões de produto:
--   * Dono de C  = usuário cujo shared.profiles.company_id = C (não há
--     owner_user_id; o dono é definido por profiles).
--   * profiles.company_id é IMUTÁVEL: uma vez setado (NULL -> empresa), não pode
--     trocar de empresa nem ser limpo. Foi a sobrescrita desse campo que causou
--     o bug de super-exposição (linhas órfãs em company_products do enzo.cliente).
--   * Membro (não-dono) é vinculado a C por uma linha direta em company_products.
--   * Produtos exibidos em /produtos para a empresa ativa = product_access do
--     dono de C (dinâmico) — NÃO as colunas `product` por membro.
--   * company_products permanece como fonte de PERTENÇA (quais empresas aparecem
--     no switcher, lido por useUserCompanies).

-- ---------------------------------------------------------------------------
-- (1) profiles.company_id imutável — elimina a causa-raiz do bug.
--
--     BEFORE UPDATE em shared.profiles:
--       * NULL  -> empresa : permitido (primeiro vínculo do dono).
--       * A     -> A       : no-op.
--       * A     -> NULL    : os fluxos de upsert (bootstrapAccount usado por
--                            atlas/salus/maestro-enroll, register-company, etc.)
--                            sempre escrevem company_id, passando NULL quando não
--                            há empresa. Tratamos isso como "não mexer": preserva
--                            o valor antigo em vez de limpar (e em vez de abortar
--                            o enroll de um usuário existente).
--       * A     -> B       : reatribuição genuína de empresa -> EXCEPTION. É o
--                            caso do bug; nunca deve acontecer.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "shared"."enforce_profile_company_immutable"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF OLD.company_id IS NOT NULL AND NEW.company_id IS DISTINCT FROM OLD.company_id THEN
    IF NEW.company_id IS NULL THEN
      -- Upsert passou NULL: preserva a empresa já vinculada (sem erro).
      NEW.company_id := OLD.company_id;
    ELSE
      RAISE EXCEPTION
        'shared.profiles.company_id e imutavel (% -> %): a empresa primaria (dono) nao pode mudar',
        OLD.company_id, NEW.company_id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION "shared"."enforce_profile_company_immutable"() OWNER TO "postgres";

DROP TRIGGER IF EXISTS "enforce_profile_company_immutable" ON "shared"."profiles";
CREATE TRIGGER "enforce_profile_company_immutable"
  BEFORE UPDATE OF "company_id" ON "shared"."profiles"
  FOR EACH ROW EXECUTE FUNCTION "shared"."enforce_profile_company_immutable"();

-- ---------------------------------------------------------------------------
-- (2) get_company_products(C) = product_access do DONO de C (dinâmico).
--
--     Guarda (SECURITY DEFINER, então gateamos manualmente em auth.uid()):
--     só retorna se o caller for o próprio dono de C (profiles.company_id = C)
--     ou membro de C (tem linha em company_products(C, auth.uid())). Caso
--     contrário retorna conjunto vazio — não vaza produtos de empresa arbitrária.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."get_company_products"("p_company_id" "uuid")
    RETURNS SETOF "public"."product_name"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT DISTINCT pa.product
  FROM shared.product_access pa
  JOIN shared.profiles owner ON owner.id = pa.user_id
  WHERE owner.company_id = p_company_id           -- product_access do(s) dono(s) de C
    AND pa.revoked_at IS NULL
    AND (
      -- caller é o próprio dono de C
      EXISTS (
        SELECT 1 FROM shared.profiles me
        WHERE me.id = auth.uid() AND me.company_id = p_company_id
      )
      -- ou caller é membro de C
      OR EXISTS (
        SELECT 1 FROM shared.company_products cp
        WHERE cp.company_id = p_company_id AND cp.user_id = auth.uid()
      )
    );
$$;

ALTER FUNCTION "public"."get_company_products"("p_company_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") IS
  'Returns the products of the OWNER of p_company_id (the user whose shared.profiles.company_id = p_company_id), computed dynamically from shared.product_access. Gated to callers who are the owner or a member (shared.company_products) of that company. Used only to filter the /produtos grid for the active company; global access guards stay per-user.';

GRANT ALL ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_company_products"("p_company_id" "uuid") TO "service_role";
