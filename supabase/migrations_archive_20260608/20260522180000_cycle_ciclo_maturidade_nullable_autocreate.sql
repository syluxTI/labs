-- CORE: ciclo de maturidade definido APÓS Priorização + cycle ROW criado
-- automaticamente no grant.
--
-- Contexto (referência: greedy-discovering-rivest plan):
--   A iteração anterior removeu a criação automática do cycle no
--   grant_product_access, mas várias telas (Diagnóstico, Mapa, Termo, etc.)
--   exigem `cycle` existir e quebram com "Ciclo ativo não encontrado".
--
-- Decisão do produto: o "ciclo de maturidade" (classificação organizacao/
-- performance/escala_sustentacao) é definido só DEPOIS da Priorização,
-- mas a entidade `core.cycles` precisa existir pra todo o resto do fluxo
-- funcionar (artifacts, current_fase, etc).
--
-- Mudanças:
--   1) ciclo_maturidade vira NULLABLE (CHECK ainda aceita os 3 valores OU NULL)
--   2) grant_product_access cria cycle 1 com ciclo_maturidade NULL,
--      current_fase='imersao', status='active'
--   3) Backfill: cria cycles pros engagements que ficaram sem na iteração
--      anterior

-- =========================================================================
-- 1. ciclo_maturidade NULLABLE
-- =========================================================================

ALTER TABLE core.cycles
  ALTER COLUMN ciclo_maturidade DROP NOT NULL;

COMMENT ON COLUMN core.cycles.ciclo_maturidade IS
  'Classificação do ciclo (organizacao_controle / performance_eficiencia / escala_sustentacao). NULL até a Priorização ser concluída — quando ainda não foi definido. CHECK constraint aceita NULL pq SQL CHECK considera NULL = UNKNOWN, não false.';

-- =========================================================================
-- 2. grant_product_access — agora cria cycle 1 junto com engagement
-- =========================================================================

DROP FUNCTION IF EXISTS public.grant_product_access(uuid, public.product_name, text, uuid);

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
  v_engagement_id          uuid;
  v_existing_engagement_id uuid;
  v_existing_cycle_id      uuid;
BEGIN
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

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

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

  IF p_product = 'core' THEN
    IF p_cs_user_id IS NULL THEN
      RAISE EXCEPTION 'CS responsável é obrigatório para liberar CORE.';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM shared.user_roles
       WHERE user_id = p_cs_user_id AND role = 'cs'
    ) THEN
      RAISE EXCEPTION 'O usuário escolhido como CS responsável não tem role cs.';
    END IF;

    SELECT company_id INTO v_company_id
      FROM public.profiles
     WHERE id = p_user_id;
    IF v_company_id IS NULL THEN
      RAISE EXCEPTION 'Cliente sem empresa vinculada. Vincule em /admin/empresas antes de liberar CORE.';
    END IF;

    SELECT id INTO v_existing_engagement_id
      FROM core.engagements
     WHERE owner_user_id = p_user_id
     LIMIT 1;

    IF v_existing_engagement_id IS NULL THEN
      INSERT INTO core.engagements (company_id, owner_user_id, cs_user_id, status, started_at)
      VALUES (v_company_id, p_user_id, p_cs_user_id, 'onboarding', now())
      RETURNING id INTO v_engagement_id;
    ELSE
      UPDATE core.engagements
         SET cs_user_id = COALESCE(cs_user_id, p_cs_user_id)
       WHERE id = v_existing_engagement_id
       RETURNING id INTO v_engagement_id;
    END IF;

    -- Cria cycle 1 se ainda não existir. ciclo_maturidade NULL — vai ser
    -- definido depois da Priorização. Sem cycle, o resto do fluxo CORE
    -- (artifacts, fases) não funciona.
    SELECT id INTO v_existing_cycle_id
      FROM core.cycles
     WHERE engagement_id = v_engagement_id
     LIMIT 1;

    IF v_existing_cycle_id IS NULL THEN
      INSERT INTO core.cycles (
        engagement_id, cycle_number, ciclo_maturidade, current_fase, status, started_at
      ) VALUES (
        v_engagement_id, 1, NULL, 'imersao', 'active', now()
      );
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.grant_product_access(uuid, public.product_name, text, uuid)
  TO authenticated;

COMMENT ON FUNCTION public.grant_product_access(uuid, public.product_name, text, uuid) IS
  'Grants a product entitlement. Staff-only (admin/director/cs). For Maestro, requires plan_code in (pro, business). For CORE, requires p_cs_user_id (must have role=cs) and creates engagement + cycle 1 (ciclo_maturidade=NULL, current_fase=imersao). Idempotent.';

-- =========================================================================
-- 3. Backfill — cria cycle pros engagements que ficaram sem
-- =========================================================================

INSERT INTO core.cycles (engagement_id, cycle_number, ciclo_maturidade, current_fase, status, started_at)
SELECT e.id, 1, NULL, 'imersao', 'active', now()
  FROM core.engagements e
 WHERE NOT EXISTS (
   SELECT 1 FROM core.cycles c WHERE c.engagement_id = e.id
 );
