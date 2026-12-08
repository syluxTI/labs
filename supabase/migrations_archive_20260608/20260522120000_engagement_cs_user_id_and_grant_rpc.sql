-- CORE: CS responsável vive no engagement (não no ciclo) + auto-criação
-- de engagement no grant_product_access pra product='core'.
--
-- Motivação (referência: greedy-discovering-rivest plan):
--   - Hoje cliente liberado pra CORE fica preso até alguém criar engagement
--     manualmente em /core/engagements/new
--   - Engagement deve nascer atomicamente com o grant, com CS responsável
--     escolhido no popup do front
--   - Como por enquanto NÃO criamos ciclo inicial (decisão de produto), o
--     cs_user_id precisa morar no engagement, não em cycles
--
-- Mudanças:
--   1) core.engagements.cs_user_id (nova coluna)
--   2) Backfill da nova coluna a partir de cycles.cs_user_id mais antigo
--   3) grant_product_access ganha 4º arg p_cs_user_id; pra CORE é obrigatório
--      e cria engagement no mesmo átimo (sem ciclo)
--   4) Backfill: clientes com product_access='core' sem engagement ganham um

-- =========================================================================
-- 1. Nova coluna engagements.cs_user_id
-- =========================================================================

ALTER TABLE core.engagements
  ADD COLUMN IF NOT EXISTS cs_user_id UUID REFERENCES auth.users(id);

CREATE INDEX IF NOT EXISTS idx_core_engagements_cs_user
  ON core.engagements(cs_user_id);

COMMENT ON COLUMN core.engagements.cs_user_id IS
  'CS responsável pelo cliente (escolhido no popup de liberação CORE). Substitui o uso de cycles.cs_user_id como source-of-truth de "quem é o CS dono". Booking strict mode lê daqui.';

-- =========================================================================
-- 2. Backfill — copia do ciclo mais antigo de cada engagement
-- =========================================================================

UPDATE core.engagements e
   SET cs_user_id = sub.cs_user_id
  FROM (
    SELECT DISTINCT ON (engagement_id)
      engagement_id, cs_user_id
    FROM core.cycles
    WHERE cs_user_id IS NOT NULL
    ORDER BY engagement_id, cycle_number ASC
  ) sub
 WHERE e.id = sub.engagement_id
   AND e.cs_user_id IS NULL;

-- =========================================================================
-- 3. grant_product_access — adiciona p_cs_user_id (obrigatório pra CORE)
--    e cria engagement atomicamente. Mantém comportamento existente pra
--    vanguard/maestro.
-- =========================================================================

DROP FUNCTION IF EXISTS public.grant_product_access(uuid, public.product_name, text);

CREATE OR REPLACE FUNCTION public.grant_product_access(
  p_user_id     uuid,
  p_product     public.product_name,
  p_plan_code   text DEFAULT NULL,
  p_cs_user_id  uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, maestro, core, pg_temp
AS $$
DECLARE
  v_caller_role            public.app_role;
  v_plan_id                uuid;
  v_company_id             uuid;
  v_existing_engagement_id uuid;
BEGIN
  -- Authorization: only staff (admin / director / cs).
  SELECT role INTO v_caller_role
    FROM shared.user_roles
   WHERE user_id = auth.uid()
   ORDER BY CASE role
              WHEN 'admin'    THEN 1
              WHEN 'director' THEN 2
              WHEN 'cs'       THEN 3
              ELSE 99
            END
   LIMIT 1;

  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'director', 'cs') THEN
    RAISE EXCEPTION 'Only admin, director, or CS can grant product access';
  END IF;

  -- Maestro: requires plan_code; same as before.
  IF p_product = 'maestro' THEN
    IF p_plan_code IS NULL OR p_plan_code NOT IN ('pro', 'business') THEN
      RAISE EXCEPTION 'Maestro grants require plan_code in (pro, business); got %', p_plan_code;
    END IF;

    SELECT id INTO v_plan_id FROM maestro.plans WHERE code = p_plan_code AND is_active;
    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Maestro plan % not found or inactive', p_plan_code;
    END IF;

    INSERT INTO maestro.paid_subscriptions (user_id, granted_by)
    VALUES (p_user_id, auth.uid())
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');

    INSERT INTO maestro.subscriptions (user_id, plan_id, status, granted_by)
    VALUES (p_user_id, v_plan_id, 'active', auth.uid());
  END IF;

  -- Entitlement (idempotent).
  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

  -- Vanguard: flip is_active true (same as before).
  -- Any grant clears the pending-approval badge.
  UPDATE public.companies c
     SET journey_status = CASE
                            WHEN c.journey_status = 'client_pending_approval'
                              THEN 'client_approved_cs'
                            ELSE c.journey_status
                          END,
         is_active      = CASE
                            WHEN p_product = 'vanguard' THEN true
                            ELSE c.is_active
                          END
    FROM public.profiles p
   WHERE p.id         = p_user_id
     AND p.company_id = c.id;

  -- CORE: cria engagement + valida CS responsável.
  IF p_product = 'core' THEN
    IF p_cs_user_id IS NULL THEN
      RAISE EXCEPTION 'CS responsável é obrigatório para liberar CORE.';
    END IF;

    -- Confere que o CS escolhido de fato tem role='cs'.
    IF NOT EXISTS (
      SELECT 1 FROM shared.user_roles
       WHERE user_id = p_cs_user_id AND role = 'cs'
    ) THEN
      RAISE EXCEPTION 'O usuário escolhido como CS responsável não tem role cs.';
    END IF;

    -- Cliente precisa de empresa vinculada (vincular em /admin/empresas).
    SELECT company_id INTO v_company_id
      FROM public.profiles
     WHERE id = p_user_id;
    IF v_company_id IS NULL THEN
      RAISE EXCEPTION 'Cliente sem empresa vinculada. Vincule em /admin/empresas antes de liberar CORE.';
    END IF;

    -- Cria engagement se não existir (idempotente em re-grant).
    SELECT id INTO v_existing_engagement_id
      FROM core.engagements
     WHERE owner_user_id = p_user_id
     LIMIT 1;

    IF v_existing_engagement_id IS NULL THEN
      INSERT INTO core.engagements (company_id, owner_user_id, cs_user_id, status, started_at)
      VALUES (v_company_id, p_user_id, p_cs_user_id, 'onboarding', now());
    ELSE
      -- Re-grant após revoke: completa cs_user_id se tava NULL (não sobrescreve
      -- vinculação existente sem ação explícita do admin).
      UPDATE core.engagements
         SET cs_user_id = COALESCE(cs_user_id, p_cs_user_id)
       WHERE id = v_existing_engagement_id;
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.grant_product_access(uuid, public.product_name, text, uuid)
  TO authenticated;

COMMENT ON FUNCTION public.grant_product_access(uuid, public.product_name, text, uuid) IS
  'Grants a product entitlement. Staff-only (admin/director/cs). For Maestro, requires plan_code in (pro, business). For CORE, requires p_cs_user_id (must have role=cs) and creates/updates core.engagements with that CS responsável. Idempotent.';

-- =========================================================================
-- 4. Backfill — clientes com product_access='core' e sem engagement
--    Cria engagement sem cs_user_id (admin precisa vincular depois via dialog).
--    Não cria ciclo (decisão de produto).
-- =========================================================================

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT pa.user_id, p.company_id
      FROM shared.product_access pa
      JOIN public.profiles p ON p.id = pa.user_id
     WHERE pa.product = 'core'
       AND pa.revoked_at IS NULL
       AND p.company_id IS NOT NULL
       -- Skip se o usuário já tem engagement
       AND NOT EXISTS (
         SELECT 1 FROM core.engagements e WHERE e.owner_user_id = pa.user_id
       )
       -- Skip se a empresa já tem engagement (de outro user — UNIQUE(company_id)).
       -- Esses clientes compartilham o engagement da empresa; admin pode
       -- transferir a ownership depois se necessário.
       AND NOT EXISTS (
         SELECT 1 FROM core.engagements e WHERE e.company_id = p.company_id
       )
  LOOP
    INSERT INTO core.engagements (company_id, owner_user_id, status, started_at)
    VALUES (r.company_id, r.user_id, 'onboarding', now());
  END LOOP;
END $$;
