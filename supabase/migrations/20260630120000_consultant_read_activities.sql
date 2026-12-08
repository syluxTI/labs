-- Consultor: leitura (sem reset) das atividades dos clientes na aba Atividades do Hub.
--
-- Hoje a aba Atividades é admin-only porque o SELECT de
-- `{maestro,atlas,salus}.activity_submissions` e de `{...}.event_enrollments`
-- é barrado por `is_admin()`. O consultor precisa VER as respostas e BAIXAR os
-- documentos gerados, mas NÃO pode resetar.
--
-- Esta migração adiciona policies SELECT ADITIVAS só para o consultor
-- (policies permissivas são OR'd — as policies admin existentes continuam).
-- O reset segue admin-only: as RPCs `admin_reset_*` checam admin internamente
-- e as tabelas `*_archive` (histórico de reset) permanecem admin-only.
--
-- `public.has_role(auth.uid(), 'consultant')` resolve para
-- `shared.user_roles_v2.role = 'consultant'` — concede só ao consultor
-- (não a diretor/CS).

/* ======================================================================
   MAESTRO
   ====================================================================== */
DROP POLICY IF EXISTS "Consultants view all submissions" ON "maestro"."activity_submissions";
CREATE POLICY "Consultants view all submissions"
  ON "maestro"."activity_submissions" FOR SELECT
  USING ("public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role"));

DROP POLICY IF EXISTS "Consultants read all enrollments" ON "maestro"."event_enrollments";
CREATE POLICY "Consultants read all enrollments"
  ON "maestro"."event_enrollments" FOR SELECT
  USING ("public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role"));

/* ======================================================================
   ATLAS
   ====================================================================== */
DROP POLICY IF EXISTS "Consultants view all submissions" ON "atlas"."activity_submissions";
CREATE POLICY "Consultants view all submissions"
  ON "atlas"."activity_submissions" FOR SELECT
  USING ("public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role"));

DROP POLICY IF EXISTS "Consultants read all enrollments" ON "atlas"."event_enrollments";
CREATE POLICY "Consultants read all enrollments"
  ON "atlas"."event_enrollments" FOR SELECT
  USING ("public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role"));

/* ======================================================================
   PULSO (salus)
   ====================================================================== */
DROP POLICY IF EXISTS "Consultants view all submissions" ON "salus"."activity_submissions";
CREATE POLICY "Consultants view all submissions"
  ON "salus"."activity_submissions" FOR SELECT
  USING ("public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role"));

DROP POLICY IF EXISTS "Consultants read all enrollments" ON "salus"."event_enrollments";
CREATE POLICY "Consultants read all enrollments"
  ON "salus"."event_enrollments" FOR SELECT
  USING ("public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role"));
