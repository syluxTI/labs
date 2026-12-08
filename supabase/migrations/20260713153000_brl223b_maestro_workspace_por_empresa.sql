-- BRL-223 Fase 2b (M4) — workspace do Maestro por EMPRESA.
--
-- Decisões (usuário, 2026-07-13):
--   * Sócios de uma empresa VEEM E CONTINUAM as atividades uns dos outros
--     (workspace compartilhado). Autor continua sendo quem submete
--     (INSERT permanece auth.uid() = user_id).
--   * Herança DINÂMICA de acesso: sócio entra no Maestro se o DONO da empresa
--     em comum tem product_access('maestro') ativo. Revogou do dono, o sócio
--     perde na hora. Por isso ensure_user_role NÃO ganha concessão por
--     herança (role persistente sobreviveria à revogação).
--
-- Definições:
--   * "empresas de X" = profiles.company_id de X (dono primário, imutável)
--     ∪ shared.company_products de X (pertença/sócio).
--   * same_workspace(viewer, owner) = compartilham ao menos uma empresa.

-- ---------------------------------------------------------------------------
-- (1) Helpers. SECURITY DEFINER evita recursão de RLS em profiles /
--     company_products dentro das policies do schema maestro.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "maestro"."same_workspace"("_viewer" uuid, "_owner" uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT _viewer = _owner OR EXISTS (
    SELECT 1
    FROM (SELECT company_id FROM shared.profiles WHERE id = _viewer AND company_id IS NOT NULL
          UNION
          SELECT company_id FROM shared.company_products WHERE user_id = _viewer) v
    JOIN (SELECT company_id FROM shared.profiles WHERE id = _owner AND company_id IS NOT NULL
          UNION
          SELECT company_id FROM shared.company_products WHERE user_id = _owner) o
      USING (company_id)
  );
$$;

COMMENT ON FUNCTION "maestro"."same_workspace" IS
  'True se os dois usuários compartilham ao menos uma empresa (dono via profiles.company_id ou sócio via company_products). Base do workspace compartilhado do Maestro (BRL-223 Fase 2b).';

CREATE OR REPLACE FUNCTION "maestro"."get_workspace_member_ids"() RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT auth.uid()
  UNION
  SELECT m.user_id
  FROM (SELECT company_id FROM shared.profiles WHERE id = auth.uid() AND company_id IS NOT NULL
        UNION
        SELECT company_id FROM shared.company_products WHERE user_id = auth.uid()) my
  JOIN (SELECT id AS user_id, company_id FROM shared.profiles WHERE company_id IS NOT NULL
        UNION
        SELECT user_id, company_id FROM shared.company_products) m
    USING (company_id);
$$;

COMMENT ON FUNCTION "maestro"."get_workspace_member_ids" IS
  'Ids do próprio caller + co-membros de qualquer empresa em comum. Usado pelo frontend/backend para consultas .in(user_id, ...) do workspace compartilhado.';

GRANT EXECUTE ON FUNCTION "maestro"."same_workspace"(uuid, uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION "maestro"."get_workspace_member_ids"() TO "authenticated";

-- ---------------------------------------------------------------------------
-- (2) RLS aditiva (policies são OR — as existentes "own" continuam valendo).
--     INSERT/DELETE não mudam em lugar nenhum.
-- ---------------------------------------------------------------------------

-- Conteúdo central
DROP POLICY IF EXISTS "Workspace members read submissions" ON "maestro"."activity_submissions";
CREATE POLICY "Workspace members read submissions"
  ON "maestro"."activity_submissions" FOR SELECT
  USING ("maestro"."same_workspace"("auth"."uid"(), "user_id"));

-- Análises (5 tabelas): sócio vê e dá feedback (UPDATE) nas análises do
-- co-membro. INSERT continua own.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['instagram_analyses','website_analyses','linkedin_analyses','tiktok_analyses','google_reviews_analyses']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Workspace members read" ON maestro.%I', t);
    EXECUTE format('CREATE POLICY "Workspace members read" ON maestro.%I FOR SELECT USING (maestro.same_workspace(auth.uid(), user_id))', t);
    EXECUTE format('DROP POLICY IF EXISTS "Workspace members update" ON maestro.%I', t);
    EXECUTE format('CREATE POLICY "Workspace members update" ON maestro.%I FOR UPDATE USING (maestro.same_workspace(auth.uid(), user_id)) WITH CHECK (maestro.same_workspace(auth.uid(), user_id))', t);
  END LOOP;
END $$;

-- Escopos do produto: sócio precisa LER os negócios/produtos do dono para o
-- picker de escopo das atividades. CRUD continua own (a FK de businesses →
-- paid_subscriptions já impede sócio sem assinatura de criar).
DROP POLICY IF EXISTS "Workspace members read businesses" ON "maestro"."businesses";
CREATE POLICY "Workspace members read businesses"
  ON "maestro"."businesses" FOR SELECT
  USING ("maestro"."same_workspace"("auth"."uid"(), "user_id"));

DROP POLICY IF EXISTS "Workspace members read products" ON "maestro"."products";
CREATE POLICY "Workspace members read products"
  ON "maestro"."products" FOR SELECT
  USING ("maestro"."same_workspace"("auth"."uid"(), "user_id"));

-- checkins, event_enrollments, subscriptions, paid_subscriptions: per-user por
-- natureza — sem mudança.

-- ---------------------------------------------------------------------------
-- (3) has_access() ganha o ramo de herança dinâmica: sócio de empresa cujo
--     DONO (profiles.company_id) tem maestro ativo. Empresas sem dono
--     resolvível (ex.: negócios secundários) não concedem por este ramo — o
--     usuário dessas empresas é o próprio detentor do entitlement.
--     has_access() é usado nas policies de program_state etc., então o sócio
--     herdado ganha leitura do drip global automaticamente.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "maestro"."has_access"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = auth.uid() AND product = 'maestro')
    OR shared.has_active_entitlement(auth.uid(), 'maestro'::public.product_name)
    OR EXISTS (
      SELECT 1
      FROM (SELECT company_id FROM shared.profiles WHERE id = auth.uid() AND company_id IS NOT NULL
            UNION
            SELECT company_id FROM shared.company_products WHERE user_id = auth.uid()) my
      JOIN shared.profiles owner_p ON owner_p.company_id = my.company_id
      WHERE owner_p.id <> auth.uid()
        AND shared.has_active_entitlement(owner_p.id, 'maestro'::public.product_name)
    );
$$;

COMMENT ON FUNCTION "maestro"."has_access" IS
  'Acesso ao Maestro: role própria, entitlement próprio, OU herança dinâmica do dono de uma empresa em comum (BRL-223 Fase 2b). A herança segue o dono: revogou dele, o sócio perde na hora.';
