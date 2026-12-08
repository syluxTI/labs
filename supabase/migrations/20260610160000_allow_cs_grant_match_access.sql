-- Permitir que CS (e director) liberem/revoguem o BRL Match pela aba Cadastros.
--
-- Bug: na tabela de Cadastros (/vanguard/cadastros) o CS clicava em "liberar"
-- o Match e a RPC grant_product_access estourava:
--   P0001 "Only admin can grant or revoke Match product access".
--
-- Causa: os triggers enforce_match_access_admin_only_{pa,ce,ue} sobre
-- shared.product_access / company_entitlements / user_entitlements chamam
-- shared.assert_admin_can_change_match(), que só liberava role 'admin'. Todos os
-- outros produtos (vanguard/maestro/core) já aceitam admin/director/cs via
-- grant_product_access; só o Match estava preso em admin.
--
-- Fix: alinhar o gate do Match ao mesmo conjunto de staff que grant_product_access
-- usa — admin, director, cs. A função mantém o nome (referenciada pelos triggers).

CREATE OR REPLACE FUNCTION "shared"."assert_admin_can_change_match"() RETURNS "void"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF public.has_role(auth.uid(), 'admin'::public.app_role)
     OR public.has_role(auth.uid(), 'director'::public.app_role)
     OR public.has_role(auth.uid(), 'cs'::public.app_role) THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'Only admin, director, or CS can grant or revoke Match product access';
END;
$$;
