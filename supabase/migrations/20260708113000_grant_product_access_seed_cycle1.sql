-- grant_product_access: liberar CORE passa a deixar o cliente 100% pronto.
--
-- Antes, a RPC criava o core.engagements mas NÃO o ciclo 1. Como toda a
-- jornada CORE (fases, kanban, visão do cliente) depende do ciclo ativo
-- (core.cycles.current_fase), o engagement nascia "órfão": inutilizável
-- ("Nenhum ciclo ativo") e bloqueado de recriação pela UNIQUE(company_id).
-- O CS então precisava ir no CORE e "criar acompanhamento" — passo que só
-- existia para semear o ciclo 1 (o form não coletava nada que o grant já
-- não soubesse).
--
-- Agora a RPC semeia o ciclo 1 junto do engagement (quando ainda não há
-- nenhum ciclo), espelhando o que o antigo useCreateEngagement fazia no
-- frontend. ciclo_maturidade continua NULL de propósito: é definido pelo
-- consultor depois da primeira reunião com o dono (Priorização). A página
-- /core/engagements/new foi removida do frontend.
--
-- O backfill no fim conserta engagements órfãos já existentes em prod
-- (criados por grants anteriores e nunca "adotados" pelo fluxo manual).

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

    -- Semente do perfil Maestro. Sem ela a página /maestro/editar-dados não
    -- encontra cadastro e o cliente trava na tela de suporte. Idempotente:
    -- não sobrescreve um perfil já existente (ex.: re-grant após revoke).
    INSERT INTO maestro.business_profiles (user_id, email, full_name, phone)
    SELECT p.id, p.email, COALESCE(NULLIF(btrim(p.full_name), ''), p.email), p.phone
      FROM public.profiles p
     WHERE p.id = p_user_id
    ON CONFLICT (user_id) DO NOTHING;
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

COMMENT ON FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text", "p_cs_user_id" "uuid") IS 'Grants a product entitlement. Staff-only (admin/director/cs). Maestro: requer plan_code in (pro, business). CORE: cria/atualiza core.engagements E semeia o ciclo 1 quando ausente; se p_cs_user_id ausente, auto-atribui via core.pick_next_cs() (round-robin). Idempotente.';

-- Backfill: engagements órfãos (sem nenhum ciclo) ganham o ciclo 1, herdando
-- o CS do engagement. Idempotente: o NOT EXISTS só pega quem ainda não tem.
INSERT INTO core.cycles (engagement_id, cycle_number, cs_user_id)
SELECT e.id, 1, e.cs_user_id
  FROM core.engagements e
 WHERE NOT EXISTS (
   SELECT 1 FROM core.cycles c WHERE c.engagement_id = e.id
 );
