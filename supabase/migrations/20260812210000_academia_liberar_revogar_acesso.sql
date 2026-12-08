-- Liberar/revogar a Academia do Gestor pela aba "Liberar acesso" do Hub.
--
-- CORRIGE: revogar a Academia não revogava nada de fato. `grant_company_product`
-- cria, além do entitlement, um papel 'client' em `user_roles_v2` e a matrícula;
-- `revoke_company_product` só mexia no entitlement. Como `academia.has_access()`
-- devolve TRUE se existir QUALQUER papel do produto, o aluno continuava entrando
-- depois de revogado — a tela dizia uma coisa e o acesso fazia outra.
-- Reproduzido no stack local antes da correção (entitlement 'revoked' e
-- has_access ainda true).
--
-- O corpo abaixo é o da função em produção, gerado com pg_get_functiondef, com
-- duas mudanças: 'academia' no search_path e o bloco IF p_product = 'academia'.
SET check_function_bodies = false;

CREATE OR REPLACE FUNCTION public.revoke_company_product(p_company_id uuid, p_product product_name)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'core', 'academia', 'pg_temp'
AS $function$
BEGIN
  IF NOT shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','cs']::shared.app_role_v2[]) THEN
    RAISE EXCEPTION 'Only admin, director, or CS can revoke product access';
  END IF;

  UPDATE shared.company_entitlements ce
     SET status = 'revoked', updated_at = now()
   WHERE ce.company_id = p_company_id
     AND ce.product = p_product
     AND ce.status IN ('active', 'trialing');


  -- Academia: desfaz o que o grant criou. Sem isto, revogar deixava o papel
  -- 'client' e a matrícula ativa para trás, e `academia.has_access()` — que
  -- aceita a existência de papel em user_roles_v2 — continuava devolvendo
  -- TRUE. Ou seja: a tela mostrava "revogado" e o aluno seguia entrando.
  IF p_product = 'academia' THEN
    -- Só o papel de CLIENTE. Quem é admin da Academia não pode perder o
    -- papel porque a empresa dele deixou de ter o produto.
    DELETE FROM shared.user_roles_v2 r
     USING shared.users_companies uc
     WHERE uc.company_id = p_company_id
       AND r.user_id = uc.user_id
       AND r.product = 'academia'
       AND r.role = 'client';

    -- Cancela, não apaga: atividade_log, tentativas e progresso referenciam a
    -- matrícula com ON DELETE RESTRICT, e a decisão do produto é manter o
    -- histórico do aluno. Reliberar depois reaproveita a mesma linha.
    UPDATE academia.matriculas m
       SET status = 'cancelada', updated_at = now()
     WHERE m.company_id = p_company_id
       AND m.status = 'ativa';
  END IF;

  IF p_product = 'vanguard' THEN
    UPDATE public.companies c
       SET is_active = false
     WHERE c.id = p_company_id
       AND c.is_active = true;
  END IF;
END;
$function$;

-- Endurece o outro lado da mesma falha: papel 'client' órfão não deve, sozinho,
-- dar acesso. Para cliente, quem manda é o entitlement (que é o que a tela
-- libera e revoga). O ramo de papel continua valendo para o staff DO PRODUTO
-- (admin da Academia), que não tem entitlement nenhum.
CREATE OR REPLACE FUNCTION academia.has_access(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
  SELECT _user_id IS NOT NULL
     AND (
       shared.has_active_entitlement(_user_id, 'academia'::public.product_name)
       OR EXISTS (
         SELECT 1 FROM shared.user_roles_v2 r
          WHERE r.user_id = _user_id
            AND r.product = 'academia'::public.product_name
            AND r.role <> 'client'
       )
       OR public.is_internal_staff(_user_id)
     );
$$;

-- ===========================================================================
-- Reliberar depois de revogar
-- ===========================================================================
--
-- Corpo atual de grant_company_product (pg_get_functiondef) com UMA mudança: o
-- INSERT da matrícula deixa de ser DO NOTHING e volta a linha para 'ativa'.
CREATE OR REPLACE FUNCTION public.grant_company_product(p_company_id uuid, p_product product_name, p_plan_code text DEFAULT NULL::text, p_cs_user_id uuid DEFAULT NULL::uuid, p_owner_user_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'core', 'academia', 'pg_temp'
AS $function$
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

    -- Reliberar tem que REATIVAR a matrícula que a revogação cancelou. Com
    -- DO NOTHING, ela ficava 'cancelada' para sempre: o aluno recuperava o
    -- acesso pelo entitlement, mas `academia.my_matricula_id()` exige status
    -- 'ativa' — ele entrava e não conseguia gravar progresso nenhum.
    -- `started_at` não é tocado: quem volta continua a mesma jornada.
    INSERT INTO academia.matriculas (user_id, company_id)
    SELECT uc.user_id, p_company_id
      FROM shared.users_companies uc
     WHERE uc.company_id = p_company_id
    ON CONFLICT (company_id, user_id) DO UPDATE
      SET status = 'ativa', updated_at = now()
    WHERE academia.matriculas.status <> 'ativa';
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
$function$;
