-- grant_product_access passa a criar a role client de vanguard quando ausente.
--
-- Bug: liberar vanguard pela tela de Cadastros (RPC grant_product_access) só
-- inseria em shared.product_access. Contas nascidas fora do fluxo vanguard
-- (ex.: evento/maestro, criadas sem user_roles_v2 product='vanguard') ficavam
-- com entitlement mas sem role — e o ClientLayout redireciona para /maestro
-- quando há role maestro e nenhuma role vanguard, mesmo com o produto
-- liberado. A role vanguard só nascia na edge function create-user.
--
-- Corpo idêntico ao de 20260713152000_brl223b_grant_product_access_sem_bp.sql,
-- com o bloco "role vanguard" adicionado após o insert em product_access.
-- O espelhamento user_roles_v2 → shared.user_roles fica com o trigger reverso.

CREATE OR REPLACE FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text" DEFAULT NULL::"text", "p_cs_user_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
    AS $$
DECLARE
  v_caller_role   public.app_role;
  v_plan_id       uuid;
  v_company_id    uuid;
  v_engagement_id uuid;
  v_picked_cs     uuid;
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
    IF EXISTS (
      SELECT 1 FROM maestro.event_enrollments WHERE user_id = p_user_id
    ) THEN
      -- Participante de evento (coorte XOR com paid_subscriptions): re-grant
      -- reativa o entitlement de evento; não cria paid_subscriptions nem
      -- subscriptions. Converter pra pago exige remover do evento antes.
      INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
      VALUES (p_user_id, 'maestro', 'maestro:event', 'active', now())
      ON CONFLICT (user_id, product) DO UPDATE
        SET status     = 'active',
            updated_at = now();
    ELSE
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

    -- (removido — BRL-223 Fase 2b) O seed de maestro.business_profiles saiu:
    -- shared.profiles é a fonte de pessoa e a empresa nasce em shared.companies
    -- via /maestro/editar-dados (RPC create_my_company) ou maestro-enroll.
  END IF;

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

  -- Entitlement sem role deixa o cliente fora do portal: o ClientLayout manda
  -- pra /maestro quem tem role maestro e nenhuma role vanguard. Garante a role
  -- client pra quem nunca teve nenhuma role vanguard (staff/admin não são
  -- afetados — já possuem a própria linha).
  IF p_product = 'vanguard' AND NOT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
     WHERE user_id = p_user_id AND product = 'vanguard'
  ) THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    VALUES (p_user_id, 'vanguard', 'client')
    ON CONFLICT DO NOTHING;
  END IF;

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
      v_picked_cs := core.pick_next_cs();
      IF v_picked_cs IS NULL THEN
        RAISE EXCEPTION 'Nenhum CS disponível para atribuição automática. Cadastre um usuário com role cs e is_active=true.';
      END IF;
      p_cs_user_id := v_picked_cs;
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

    -- O engagement é único por empresa (UNIQUE(company_id)). A verificação de
    -- existência precisa ser por company_id (não por owner_user_id), senão o
    -- grant para um 2º usuário da empresa tenta inserir e viola a constraint.
    SELECT id INTO v_engagement_id
      FROM core.engagements
     WHERE company_id = v_company_id
     LIMIT 1;

    IF v_engagement_id IS NULL THEN
      INSERT INTO core.engagements (company_id, owner_user_id, cs_user_id, status, started_at)
      VALUES (v_company_id, p_user_id, p_cs_user_id, 'onboarding', now())
      RETURNING id INTO v_engagement_id;
    ELSE
      UPDATE core.engagements
         SET cs_user_id = COALESCE(cs_user_id, p_cs_user_id)
       WHERE id = v_engagement_id;
    END IF;

    -- Semeia o ciclo 1 quando o engagement ainda não tem nenhum ciclo, para a
    -- jornada (Imersão em diante) funcionar desde o grant. current_fase e
    -- status usam os defaults da tabela ('imersao' / 'active').
    -- ciclo_maturidade fica NULL: só é definido pelo consultor na Priorização.
    IF NOT EXISTS (
      SELECT 1 FROM core.cycles WHERE engagement_id = v_engagement_id
    ) THEN
      INSERT INTO core.cycles (engagement_id, cycle_number, cs_user_id)
      VALUES (v_engagement_id, 1, p_cs_user_id);
    END IF;
  END IF;
END;
$$;

COMMENT ON FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text", "p_cs_user_id" "uuid") IS 'Grants a product entitlement. Staff-only (admin/director/cs). Maestro: requer plan_code in (pro, business); não semeia mais maestro.business_profiles (BRL-223 Fase 2b). Vanguard: garante user_roles_v2 role=client quando o usuário não tem role vanguard (contas de evento promovidas). CORE: cria/atualiza core.engagements E semeia o ciclo 1 quando ausente; se p_cs_user_id ausente, auto-atribui via core.pick_next_cs() (round-robin). Idempotente.';
