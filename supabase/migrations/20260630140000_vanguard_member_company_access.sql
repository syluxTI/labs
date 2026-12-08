-- Vanguard (e tabelas-cliente correlatas) passam a reconhecer MEMBRO de empresa,
-- não só o dono primário. Alinha o data-layer ao modelo de co-domínio dinâmico
-- (decisão de 2026-06-26, vide migração 20260626160000 no Core): um usuário
-- vinculado a uma empresa C — dono primário (shared.profiles.company_id = C) OU
-- membro (linha em shared.company_products(C, user)) — co-opera C.
--
-- Problema corrigido: todas as ~19 policies "Clients can ..." escopavam por
--   company_id IN (SELECT company_id FROM shared.profiles WHERE id = auth.uid())
-- ou seja, SÓ a empresa primária. Um membro que trocava para uma empresa
-- secundária no switcher de /produtos via o Vanguard VAZIO: não lia diagnóstico,
-- devolutiva, planejamento, contatos, timeline, chat nem KRs — e nem conseguia
-- INICIAR um diagnóstico (o INSERT também era primary-only). O switcher já
-- enxergava a empresa (shared.companies tem policy member-aware desde
-- 20260623120000), mas o data-layer nunca recebeu o mesmo tratamento.
--
-- Escopo: tabelas-cliente de Vanguard/consultoria/chat/empresa. NÃO toca o
-- produto `match` (tem semântica própria de "active member"). As policies de
-- staff (is_internal_staff) e as baseadas em respondent_id (respondente gerencia
-- as próprias respostas/sessão) ficam intactas — o membro vira respondente ao
-- criar a sessão e escreve respostas por elas.

-- ---------------------------------------------------------------------------
-- Helper central: usuário pertence à empresa (dono primário OU membro).
-- SECURITY DEFINER pra ler shared.profiles / shared.company_products sem recursão
-- de RLS dentro das policies que o chamam.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "shared"."user_in_company"("_user_id" "uuid", "_company_id" "uuid")
  RETURNS boolean
  LANGUAGE "sql" STABLE SECURITY DEFINER
  SET "search_path" TO 'shared', 'public', 'pg_temp'
  AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.profiles p
    WHERE p.id = _user_id AND p.company_id = _company_id
  ) OR EXISTS (
    SELECT 1 FROM shared.company_products cp
    WHERE cp.user_id = _user_id AND cp.company_id = _company_id
  );
$$;

ALTER FUNCTION "shared"."user_in_company"("_user_id" "uuid", "_company_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "shared"."user_in_company"("_user_id" "uuid", "_company_id" "uuid") IS
  'True if the user is linked to the company: primary owner (shared.profiles.company_id) OR member (shared.company_products). Used by client RLS policies to grant a secondary-company member the same data access as the owner (co-ownership model).';

-- ---------------------------------------------------------------------------
-- vanguard.diagnostic_sessions
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company sessions" ON "vanguard"."diagnostic_sessions";
CREATE POLICY "Clients can view own company sessions" ON "vanguard"."diagnostic_sessions"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "Clients can insert sessions for own company" ON "vanguard"."diagnostic_sessions";
CREATE POLICY "Clients can insert sessions for own company" ON "vanguard"."diagnostic_sessions"
  FOR INSERT WITH CHECK ("shared"."user_in_company"("auth"."uid"(), "company_id"));

-- ---------------------------------------------------------------------------
-- vanguard.diagnostic_answers (escopada por session -> company)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company answers" ON "vanguard"."diagnostic_answers";
CREATE POLICY "Clients can view own company answers" ON "vanguard"."diagnostic_answers"
  FOR SELECT USING ("session_id" IN (
    SELECT "ds"."id" FROM "vanguard"."diagnostic_sessions" "ds"
    WHERE "shared"."user_in_company"("auth"."uid"(), "ds"."company_id")
  ));

-- ---------------------------------------------------------------------------
-- public.consulting_sessions (devolutiva + planejamento)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company sessions" ON "public"."consulting_sessions";
CREATE POLICY "Clients can view own company sessions" ON "public"."consulting_sessions"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "Clients can view own cancelled sessions" ON "public"."consulting_sessions";
CREATE POLICY "Clients can view own cancelled sessions" ON "public"."consulting_sessions"
  FOR SELECT USING (("status" = 'cancelled'::"text") AND "shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "Clients can insert sessions for own company" ON "public"."consulting_sessions";
CREATE POLICY "Clients can insert sessions for own company" ON "public"."consulting_sessions"
  FOR INSERT WITH CHECK ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "Clients can update planning progress" ON "public"."consulting_sessions";
CREATE POLICY "Clients can update planning progress" ON "public"."consulting_sessions"
  FOR UPDATE USING ("shared"."user_in_company"("auth"."uid"(), "company_id"))
  WITH CHECK ("shared"."user_in_company"("auth"."uid"(), "company_id"));

-- ---------------------------------------------------------------------------
-- public.company_contacts
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company contacts" ON "public"."company_contacts";
CREATE POLICY "Clients can view own company contacts" ON "public"."company_contacts"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

-- ---------------------------------------------------------------------------
-- public.company_timeline_events
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company timeline" ON "public"."company_timeline_events";
CREATE POLICY "Clients can view own company timeline" ON "public"."company_timeline_events"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

-- ---------------------------------------------------------------------------
-- public.company_products (tabela legada por-empresa; display)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company products" ON "public"."company_products";
CREATE POLICY "Clients can view own company products" ON "public"."company_products"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

-- ---------------------------------------------------------------------------
-- public.chat_messages
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company messages" ON "public"."chat_messages";
CREATE POLICY "Clients can view own company messages" ON "public"."chat_messages"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "Clients can send messages for own company" ON "public"."chat_messages";
CREATE POLICY "Clients can send messages for own company" ON "public"."chat_messages"
  FOR INSERT WITH CHECK (
    "shared"."user_in_company"("auth"."uid"(), "company_id")
    AND ("sender_type" = 'client'::"text")
    AND ("sender_id" = "auth"."uid"())
  );

-- ---------------------------------------------------------------------------
-- vanguard.kr_evidence_feedback / _rejections / _review
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "kr_evidence_feedback: client read own" ON "vanguard"."kr_evidence_feedback";
CREATE POLICY "kr_evidence_feedback: client read own" ON "vanguard"."kr_evidence_feedback"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "kr_evidence_rejections: client read own" ON "vanguard"."kr_evidence_rejections";
CREATE POLICY "kr_evidence_rejections: client read own" ON "vanguard"."kr_evidence_rejections"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "kr_evidence_review: client read own" ON "vanguard"."kr_evidence_review";
CREATE POLICY "kr_evidence_review: client read own" ON "vanguard"."kr_evidence_review"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "kr_evidence_review: client insert own" ON "vanguard"."kr_evidence_review";
CREATE POLICY "kr_evidence_review: client insert own" ON "vanguard"."kr_evidence_review"
  FOR INSERT WITH CHECK (
    "shared"."user_in_company"("auth"."uid"(), "company_id")
    AND ("evidence_status" = 'submitted'::"text")
  );

DROP POLICY IF EXISTS "kr_evidence_review: client resubmit own" ON "vanguard"."kr_evidence_review";
CREATE POLICY "kr_evidence_review: client resubmit own" ON "vanguard"."kr_evidence_review"
  FOR UPDATE USING ("shared"."user_in_company"("auth"."uid"(), "company_id"))
  WITH CHECK (
    "shared"."user_in_company"("auth"."uid"(), "company_id")
    AND ("evidence_status" = 'submitted'::"text")
  );

-- ---------------------------------------------------------------------------
-- shared.companies (perfil da empresa: ler + editar). Já havia uma policy
-- member-aware só de SELECT ("Clients can view member companies", 20260623120000);
-- reescrevemos a "own company" pra também cobrir membro e estendemos ao UPDATE.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company" ON "shared"."companies";
CREATE POLICY "Clients can view own company" ON "shared"."companies"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "id"));

DROP POLICY IF EXISTS "Clients can update own company profile" ON "shared"."companies";
CREATE POLICY "Clients can update own company profile" ON "shared"."companies"
  FOR UPDATE USING ("shared"."user_in_company"("auth"."uid"(), "id"))
  WITH CHECK ("shared"."user_in_company"("auth"."uid"(), "id"));

-- ---------------------------------------------------------------------------
-- vanguard.brand_audit_sessions (diagnóstico de marca). INSERT/UPDATE mantêm o
-- recorte user_id = auth.uid() (auditoria pertence a quem a criou); só a
-- pertença à empresa passa a reconhecer membro.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can read own company brand audits" ON "vanguard"."brand_audit_sessions";
CREATE POLICY "Users can read own company brand audits" ON "vanguard"."brand_audit_sessions"
  FOR SELECT USING ("shared"."user_in_company"("auth"."uid"(), "company_id"));

DROP POLICY IF EXISTS "Users can create brand audits for own company" ON "vanguard"."brand_audit_sessions";
CREATE POLICY "Users can create brand audits for own company" ON "vanguard"."brand_audit_sessions"
  FOR INSERT WITH CHECK (
    ("user_id" = "auth"."uid"())
    AND "shared"."user_in_company"("auth"."uid"(), "company_id")
  );

DROP POLICY IF EXISTS "Users can update own brand audits" ON "vanguard"."brand_audit_sessions";
CREATE POLICY "Users can update own brand audits" ON "vanguard"."brand_audit_sessions"
  FOR UPDATE USING (
    ("user_id" = "auth"."uid"())
    AND "shared"."user_in_company"("auth"."uid"(), "company_id")
  );

-- ---------------------------------------------------------------------------
-- vanguard.diagnostic_block_scores (escopada por session -> company)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can view own company scores" ON "vanguard"."diagnostic_block_scores";
CREATE POLICY "Clients can view own company scores" ON "vanguard"."diagnostic_block_scores"
  FOR SELECT USING ("session_id" IN (
    SELECT "ds"."id" FROM "vanguard"."diagnostic_sessions" "ds"
    WHERE "shared"."user_in_company"("auth"."uid"(), "ds"."company_id")
  ));
