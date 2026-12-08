-- BRL-71: Acesso de staff (impersonation) contamina o "tempo sem entrar" no pipeline.
--
-- O pipeline do CS calcula "Xd sem entrar" a partir de auth.users.last_sign_in_at
-- do cliente. Quando um staff (admin/consultor/cs) usa "Acessar como cliente"
-- (impersonation, BRL-46), o fluxo chama supabase.auth.verifyOtp({ magiclink }),
-- e o Supabase Auth sobrescreve last_sign_in_at do cliente como se ele tivesse
-- acabado de entrar. Resultado: clientes inativos parecem ativos e o CS perde o
-- sinal de cobrança de presença.
--
-- Como o Auth só guarda o ÚLTIMO login (o valor genuíno anterior é perdido), não
-- dá para filtrar depois. A correção mantém um carimbo próprio de acesso genuíno
-- do cliente (shared.profiles.last_client_seen_at), gravado pelo frontend apenas
-- quando é o cliente de verdade (não durante impersonation), e faz o pipeline ler
-- desse carimbo em vez de auth.users.last_sign_in_at.

-- 1. Coluna de acesso genuíno na tabela real (public.profiles é uma view sobre ela).
ALTER TABLE "shared"."profiles"
  ADD COLUMN IF NOT EXISTS "last_client_seen_at" timestamp with time zone;

COMMENT ON COLUMN "shared"."profiles"."last_client_seen_at" IS
  'Último acesso GENUÍNO do cliente à plataforma (gravado por record_client_self_access). Não é atualizado durante impersonation de staff, ao contrário de auth.users.last_sign_in_at. Fonte do "tempo sem entrar" no pipeline do CS (BRL-71).';

-- 2. Backfill: semeia a partir do último login conhecido para o pipeline não ficar
--    em branco no deploy. Valores contaminados por impersonations passadas
--    auto-corrigem no próximo login genuíno do cliente.
UPDATE "shared"."profiles" p
SET "last_client_seen_at" = u."last_sign_in_at"
FROM "auth"."users" u
JOIN "shared"."user_roles" ur ON ur."user_id" = u."id" AND ur."role" = 'client'
WHERE u."id" = p."id"
  AND p."last_client_seen_at" IS NULL
  AND u."last_sign_in_at" IS NOT NULL;

-- 3. RPC de escrita: o cliente carimba o próprio acesso. SECURITY DEFINER para
--    poder gravar em shared.profiles; só grava se o caller for de fato 'client'
--    (staff impersonando nunca chega aqui — o frontend guarda com isImpersonating()).
CREATE OR REPLACE FUNCTION "public"."record_client_self_access"() RETURNS void
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM shared.user_roles
    WHERE user_id = auth.uid() AND role = 'client'
  ) THEN
    RETURN;
  END IF;

  UPDATE shared.profiles
  SET last_client_seen_at = now()
  WHERE id = auth.uid();
END;
$$;

ALTER FUNCTION "public"."record_client_self_access"() OWNER TO "postgres";

GRANT ALL ON FUNCTION "public"."record_client_self_access"() TO "anon";
GRANT ALL ON FUNCTION "public"."record_client_self_access"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."record_client_self_access"() TO "service_role";

-- 4. RPC de leitura do pipeline: lê o carimbo genuíno em vez de
--    auth.users.last_sign_in_at. Mantém o nome da coluna de retorno
--    (last_sign_in_at), o gate de staff e o filtro role='client' — o frontend
--    (PipelineKanban / CompanyKanbanBoard) não muda.
CREATE OR REPLACE FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) RETURNS TABLE("company_id" "uuid", "last_sign_in_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT p.company_id, MAX(p.last_client_seen_at)::timestamptz
    FROM shared.profiles p
    JOIN shared.user_roles ur ON ur.user_id = p.id AND ur.role = 'client'
    WHERE p.company_id = ANY(p_company_ids)
    GROUP BY p.company_id;
END;
$$;

ALTER FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) OWNER TO "postgres";
