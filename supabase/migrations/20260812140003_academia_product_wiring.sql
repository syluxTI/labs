-- Academia do Gestor — passo 4/4: wiring do produto.
--
-- Três coisas que o produto precisa para existir de verdade:
--   1. plano em shared.product_plans  (FK DURA — sem ele o primeiro grant falha)
--   2. linha em shared.product_visibility (nasce DESLIGADA)
--   3. ramo 'academia' em public.grant_company_product
--
-- NÃO clonamos 20260617120003_salus_shared_entitlement_wiring.sql na parte de
-- triggers: shared.dw_product_access_to_entitlements foi removido na Fase 2
-- (20260730150000) e shared.product_access / user_entitlements estão em
-- quarantine. O trio Salus está desatualizado nesse ponto.

-- ---------------------------------------------------------------------------
-- 1. Plano
-- ---------------------------------------------------------------------------
-- shared.company_entitlements.plan_id tem FK para shared.product_plans(id)
-- (baseline:11475) e grant_company_product monta v_plan_id como
-- p_product || ':standard'. Sem esta linha, liberar Academia para a primeira
-- empresa estoura violação de FK.
INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete, is_active)
VALUES ('academia:standard', 'academia', 'Academia do Gestor', 'standard', NULL, true, true)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Switch global de visibilidade — começa DESLIGADO
-- ---------------------------------------------------------------------------
-- Staff bypassa o switch (useProductVisibility.ts), então dá para validar em
-- produção sem expor o card a clientes. Ligar quando a UI estiver pronta.
INSERT INTO shared.product_visibility (product_name, is_enabled)
VALUES ('academia', false)
ON CONFLICT (product_name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. grant_company_product ganha o ramo 'academia'
-- ---------------------------------------------------------------------------
-- Corpo idêntico ao de 20260730150000_entitlements_fase2_company_entitlements.sql
-- exceto por: (a) 'academia' no search_path, (b) o bloco IF p_product =
-- 'academia' que cria a role client e a matrícula. A migração
-- 20260714210000_grant_product_access_cria_role_vanguard.sql existe justamente
-- porque entitlement sem role deixa o cliente fora do portal.
CREATE OR REPLACE FUNCTION public.grant_company_product(
  p_company_id uuid,
  p_product public.product_name,
  p_plan_code text DEFAULT NULL,
  p_cs_user_id uuid DEFAULT NULL,
  p_owner_user_id uuid DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'core', 'academia', 'pg_temp'
AS $$
DECLARE
  v_plan_id       text;
  v_owner         uuid;
  v_engagement_id uuid;
  v_picked_cs     uuid;
BEGIN
  IF NOT shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','cs']::shared.app_role_v2[]) THEN
    RAISE EXCEPTION 'Only admin, director, or CS can grant product access';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM shared.companies c WHERE c.id = p_company_id) THEN
    RAISE EXCEPTION 'Empresa % não encontrada', p_company_id;
  END IF;

  -- "Dono" operacional (owner_user_id do engagement Core, billing maestro):
  -- o informado, senão o membro mais antigo da empresa.
  v_owner := COALESCE(
    p_owner_user_id,
    (SELECT uc.user_id FROM shared.users_companies uc
      WHERE uc.company_id = p_company_id
      ORDER BY uc.granted_at, uc.user_id LIMIT 1)
  );

  IF p_product = 'maestro' THEN
    IF v_owner IS NOT NULL AND EXISTS (
      SELECT 1 FROM maestro.event_enrollments WHERE user_id = v_owner
    ) THEN
      v_plan_id := 'maestro:event';
    ELSE
      IF p_plan_code IS NULL OR p_plan_code NOT IN ('pro', 'business') THEN
        RAISE EXCEPTION 'Maestro grants require plan_code in (pro, business); got %', p_plan_code;
      END IF;
      v_plan_id := 'maestro:' || p_plan_code;

      IF v_owner IS NULL THEN
        RAISE EXCEPTION 'Empresa sem nenhum usuário vinculado; vincule um usuário antes de liberar o Maestro pago.';
      END IF;

      INSERT INTO maestro.paid_subscriptions (user_id, granted_by)
      VALUES (v_owner, auth.uid())
      ON CONFLICT (user_id) DO NOTHING;

      UPDATE maestro.subscriptions
         SET status = 'cancelled', cancelled_at = now()
       WHERE user_id = v_owner
         AND status IN ('active', 'past_due');

      INSERT INTO maestro.subscriptions (user_id, plan_id, status, granted_by)
      SELECT v_owner, mp.id, 'active', auth.uid()
        FROM maestro.plans mp
       WHERE mp.code = p_plan_code AND mp.is_active;
    END IF;
  ELSE
    v_plan_id := p_product::text || ':standard';
  END IF;

  INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
  VALUES (p_company_id, p_product, v_plan_id, 'active', now())
  ON CONFLICT (company_id, product)
  DO UPDATE SET status = 'active', updated_at = now();

  -- Entitlement sem role deixa o cliente fora do portal: garante a role
  -- vanguard client para os membros que nunca tiveram nenhuma.
  IF p_product = 'vanguard' THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    SELECT uc.user_id, 'vanguard', 'client'
      FROM shared.users_companies uc
     WHERE uc.company_id = p_company_id
       AND NOT EXISTS (
         SELECT 1 FROM shared.user_roles_v2 r
          WHERE r.user_id = uc.user_id AND r.product = 'vanguard'
       )
    ON CONFLICT DO NOTHING;
  END IF;


  -- Academia do Gestor: mesma lógica do vanguard (entitlement sem role deixa o
  -- cliente fora do portal) + a matrícula, que é a âncora de toda a trajetória
  -- do aluno (progresso, tentativas, atividade_log).
  IF p_product = 'academia' THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    SELECT uc.user_id, 'academia', 'client'
      FROM shared.users_companies uc
     WHERE uc.company_id = p_company_id
       AND NOT EXISTS (
         SELECT 1 FROM shared.user_roles_v2 r
          WHERE r.user_id = uc.user_id AND r.product = 'academia'
       )
    ON CONFLICT DO NOTHING;

    INSERT INTO academia.matriculas (user_id, company_id)
    SELECT uc.user_id, p_company_id
      FROM shared.users_companies uc
     WHERE uc.company_id = p_company_id
    ON CONFLICT (company_id, user_id) DO NOTHING;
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
   WHERE c.id = p_company_id;

  IF p_product = 'core' THEN
    IF p_cs_user_id IS NULL THEN
      v_picked_cs := core.pick_next_cs();
      IF v_picked_cs IS NULL THEN
        RAISE EXCEPTION 'Nenhum CS disponível para atribuição automática. Cadastre um usuário com role cs e is_active=true.';
      END IF;
      p_cs_user_id := v_picked_cs;
    END IF;

    IF NOT shared.has_role_v2(p_cs_user_id, 'vanguard', 'cs') THEN
      RAISE EXCEPTION 'O usuário escolhido como CS responsável não tem role cs.';
    END IF;

    IF v_owner IS NULL THEN
      RAISE EXCEPTION 'Empresa sem nenhum usuário vinculado. Vincule em /admin/empresas antes de liberar CORE.';
    END IF;

    SELECT id INTO v_engagement_id
      FROM core.engagements
     WHERE company_id = p_company_id
     LIMIT 1;

    IF v_engagement_id IS NULL THEN
      INSERT INTO core.engagements (company_id, owner_user_id, cs_user_id, status, started_at)
      VALUES (p_company_id, v_owner, p_cs_user_id, 'onboarding', now())
      RETURNING id INTO v_engagement_id;
    ELSE
      UPDATE core.engagements
         SET cs_user_id = COALESCE(cs_user_id, p_cs_user_id)
       WHERE id = v_engagement_id;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM core.cycles WHERE engagement_id = v_engagement_id
    ) THEN
      INSERT INTO core.cycles (engagement_id, cycle_number, cs_user_id)
      VALUES (v_engagement_id, 1, p_cs_user_id);
    END IF;
  END IF;
END;
$$;

COMMENT ON FUNCTION public.grant_company_product IS
  'Fase 2 TI-390: concede um produto A UMA EMPRESA (company_entitlements). Forma canônica de grant; grant_product_access(user, ...) é wrapper que resolve a empresa do usuário. Ramos com efeito colateral: vanguard (role), core (engagement+cycle), maestro (billing), academia (role + matrícula).';

GRANT EXECUTE ON FUNCTION public.grant_company_product(uuid, public.product_name, text, uuid, uuid)
  TO authenticated, service_role;
