-- BRL-202: cliente edita os próprios dados e os da empresa da qual é DONO.
-- Dono = perfil cujo shared.profiles.company_id aponta para a empresa.
-- Sócios (vínculo via shared.company_products) continuam LENDO a empresa
-- (policies de SELECT member-aware de 20260630140000 ficam como estão), mas
-- deixam de poder editá-la: o UPDATE de shared.companies volta a ser
-- owner-only, desfazendo o alargamento para membro feito em 20260630140000.

CREATE OR REPLACE FUNCTION "shared"."user_owns_company"("_user_id" "uuid", "_company_id" "uuid")
RETURNS boolean
LANGUAGE "sql" STABLE SECURITY DEFINER
SET "search_path" TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "shared"."profiles" p
    WHERE p."id" = _user_id AND p."company_id" = _company_id
  );
$$;

ALTER FUNCTION "shared"."user_owns_company"("_user_id" "uuid", "_company_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "shared"."user_owns_company"("_user_id" "uuid", "_company_id" "uuid") IS
  'Dono da empresa: perfil cujo company_id aponta para ela (shared.profiles). Diferente de user_in_company, NÃO inclui sócios/membros de shared.company_products.';

DROP POLICY IF EXISTS "Clients can update own company profile" ON "shared"."companies";
CREATE POLICY "Clients can update own company profile" ON "shared"."companies"
  FOR UPDATE USING ("shared"."user_owns_company"("auth"."uid"(), "id"))
  WITH CHECK ("shared"."user_owns_company"("auth"."uid"(), "id"));
