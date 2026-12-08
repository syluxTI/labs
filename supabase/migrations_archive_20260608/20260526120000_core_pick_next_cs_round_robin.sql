-- CORE: round-robin de CS na liberação automática.
--
-- Antes: grant_product_access exigia p_cs_user_id pra CORE (admin escolhia
-- no popup LiberarCoreDialog).
-- Agora: se p_cs_user_id IS NULL, auto-atribui o CS com menos engagements
-- ativos (mesma ideia da rotatividade do register-company do Vanguard, mas
-- contando engagements em core.engagements em vez de company_team_members).
--
-- Mantém retrocompat: caller ainda pode passar p_cs_user_id explicitamente
-- (ex: CoreVincularStaffDialog na Carteira) e a validação de role permanece.

-- =========================================================================
-- 1. core.pick_next_cs(): seleciona o CS com menor carga
-- =========================================================================

CREATE OR REPLACE FUNCTION core.pick_next_cs()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'shared', 'core', 'public', 'pg_temp'
AS $function$
  WITH cs_pool AS (
    SELECT ur.user_id, p.email
    FROM shared.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.role = 'cs'
      AND p.is_active = true
      AND p.email NOT LIKE '%.teste@vanguard.com.br'
      AND p.email NOT LIKE '%.test@vanguard.com.br'
      AND p.email NOT LIKE 'cs.teste@%'
      AND p.email NOT LIKE 'cs.test@%'
  ),
  loads AS (
    SELECT
      pool.user_id,
      pool.email,
      COUNT(e.id) AS active_engagements
    FROM cs_pool pool
    LEFT JOIN core.engagements e
      ON e.cs_user_id = pool.user_id
     AND e.status NOT IN ('cancelled', 'completed')
    GROUP BY pool.user_id, pool.email
  )
  SELECT user_id
  FROM loads
  ORDER BY active_engagements ASC, email ASC
  LIMIT 1;
$function$;

GRANT EXECUTE ON FUNCTION core.pick_next_cs() TO authenticated;

COMMENT ON FUNCTION core.pick_next_cs() IS
  'Retorna o user_id do CS com menos engagements ativos (status != cancelled/completed). Tiebreaker: email ASC. Exclui usuarios de teste (.teste@vanguard, .test@vanguard, cs.teste@, cs.test@). NULL quando nenhum CS elegível existe.';

-- =========================================================================
-- 2. grant_product_access — auto-pick CS quando p_cs_user_id IS NULL
-- =========================================================================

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
  v_picked_cs              uuid;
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

  -- CORE: cria engagement + atribui CS responsável (auto-pick quando ausente).
  IF p_product = 'core' THEN
    -- NOVO: se caller não passou cs_user_id, faz round-robin automático.
    IF p_cs_user_id IS NULL THEN
      v_picked_cs := core.pick_next_cs();
      IF v_picked_cs IS NULL THEN
        RAISE EXCEPTION 'Nenhum CS disponível para atribuição automática. Cadastre um usuário com role cs e is_active=true.';
      END IF;
      p_cs_user_id := v_picked_cs;
    END IF;

    -- Confere que o CS escolhido (manual ou automático) de fato tem role='cs'.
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
  'Grants a product entitlement. Staff-only (admin/director/cs). Maestro: requer plan_code in (pro, business). CORE: cria/atualiza core.engagements; se p_cs_user_id ausente, auto-atribui via core.pick_next_cs() (round-robin). Idempotente.';
