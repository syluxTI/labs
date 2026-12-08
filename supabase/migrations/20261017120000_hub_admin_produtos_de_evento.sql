-- Hub › Liberar acesso — o administrador altera os PRODUTOS DE EVENTO
-- (Atlas, Pulso = 'salus', Maestro-evento) de cada usuário de uma empresa.
--
-- Até aqui isso só acontecia pelo próprio usuário (atlas/salus/maestro-enroll e
-- *-claim-event, com o código do evento) ou por SQL à mão. A aba "Liberar
-- acesso" não oferece Atlas nem Pulso, e nada movia alguém de evento.
--
-- O QUE "TER O PRODUTO DE EVENTO" SIGNIFICA (o mesmo que as edge functions
-- de inscrição gravam):
--   * shared.company_entitlements  — o produto ativo NA EMPRESA
--                                    (atlas:standard / salus:standard / maestro:event);
--   * shared.user_roles_v2         — papel 'client' do usuário no produto;
--   * <schema>.event_enrollments   — a inscrição no evento (PK user_id: um
--                                    evento por produto). É ela que gera o
--                                    selo "Conta criada em evento · X".
--
-- REMOVER desfaz os três, com dois cuidados:
--   * O papel tem que sair: `<schema>.has_access()` libera com QUALQUER papel
--     no produto, então revogar só o entitlement deixava o usuário entrando.
--   * O entitlement é da EMPRESA. Se outro membro dela segue no produto
--     (inscrição ou papel), ele fica — e a resposta avisa que este usuário
--     continua entrando pelo vínculo com a empresa. No Maestro só o plano de
--     EVENTO é revogado aqui: assinatura paga não se desfaz por esta tela.
--
-- Maestro: inscrição em evento e assinatura paga são exclusivas por usuário
-- (trigger trg_event_xor_paid). Inscrever um assinante pago é recusado com
-- mensagem clara, em vez do erro cru do trigger.
--
-- Acesso: só administrador (vanguard admin), checado dentro das funções.

-- ===========================================================================
-- Estado atual da empresa para o diálogo
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.admin_event_products_state(p_company_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT shared.has_role_v2(auth.uid(), 'vanguard', 'admin') THEN
    RAISE EXCEPTION 'Apenas administradores podem ver os produtos de evento.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN jsonb_build_object(
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'user_id', uc.user_id,
               'email',   u.email,
               'events',  jsonb_build_object(
                 'atlas',   (SELECT e.event_id FROM atlas.event_enrollments e   WHERE e.user_id = uc.user_id),
                 'salus',   (SELECT e.event_id FROM salus.event_enrollments e   WHERE e.user_id = uc.user_id),
                 'maestro', (SELECT e.event_id FROM maestro.event_enrollments e WHERE e.user_id = uc.user_id)
               ),
               -- Acesso efetivo no produto, pela mesma regra de has_access():
               -- papel no produto OU entitlement ativo da empresa.
               'access',  jsonb_build_object(
                 'atlas',   shared.has_active_entitlement(uc.user_id, 'atlas')
                            OR EXISTS (SELECT 1 FROM shared.user_roles_v2 r WHERE r.user_id = uc.user_id AND r.product = 'atlas'),
                 'salus',   shared.has_active_entitlement(uc.user_id, 'salus')
                            OR EXISTS (SELECT 1 FROM shared.user_roles_v2 r WHERE r.user_id = uc.user_id AND r.product = 'salus'),
                 'maestro', shared.has_active_entitlement(uc.user_id, 'maestro')
                            OR EXISTS (SELECT 1 FROM shared.user_roles_v2 r WHERE r.user_id = uc.user_id AND r.product = 'maestro')
               ),
               'maestro_pago', EXISTS (SELECT 1 FROM maestro.paid_subscriptions ps WHERE ps.user_id = uc.user_id)
             ) ORDER BY uc.granted_at, uc.user_id)
        FROM shared.users_companies uc
        JOIN auth.users u ON u.id = uc.user_id
       WHERE uc.company_id = p_company_id
    ), '[]'::jsonb),
    'entitlements', COALESCE((
      SELECT jsonb_object_agg(ce.product, jsonb_build_object('status', ce.status, 'plan_id', ce.plan_id))
        FROM shared.company_entitlements ce
       WHERE ce.company_id = p_company_id
         AND ce.product IN ('atlas', 'salus', 'maestro')
    ), '{}'::jsonb),
    'events', jsonb_build_object(
      'atlas', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', ev.id, 'name', ev.name, 'slug', ev.slug, 'active', ev.active)
                         ORDER BY ev.active DESC, ev.created_at DESC)
          FROM atlas.enrollment_events ev), '[]'::jsonb),
      'salus', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', ev.id, 'name', ev.name, 'slug', ev.slug, 'active', ev.active)
                         ORDER BY ev.active DESC, ev.created_at DESC)
          FROM salus.enrollment_events ev), '[]'::jsonb),
      'maestro', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', ev.id, 'name', ev.name, 'slug', ev.slug, 'active', ev.active)
                         ORDER BY ev.active DESC, ev.created_at DESC)
          FROM maestro.enrollment_events ev), '[]'::jsonb)
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_event_products_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_event_products_state(uuid) TO authenticated, service_role;

-- ===========================================================================
-- Liberar / mover / remover um produto de evento de um usuário
--   p_event_id NOT NULL → inscreve (ou move) no evento e libera o produto;
--   p_event_id NULL     → remove o produto de evento do usuário.
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.admin_set_event_product(
  p_user_id    uuid,
  p_company_id uuid,
  p_product    public.product_name,
  p_event_id   uuid DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $function$
DECLARE
  v_plan            text;
  v_event_name      text;
  v_outros          int := 0;
  v_mantem_empresa  boolean := false;
BEGIN
  IF NOT shared.has_role_v2(auth.uid(), 'vanguard', 'admin') THEN
    RAISE EXCEPTION 'Apenas administradores podem alterar produtos de evento.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Daqui em diante p_product vira nome de schema em format(%I): só os três.
  IF p_product IS NULL OR p_product NOT IN ('atlas', 'salus', 'maestro') THEN
    RAISE EXCEPTION 'Produto % não é um produto de evento (atlas, salus, maestro).', p_product;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.users_companies
     WHERE user_id = p_user_id AND company_id = p_company_id
  ) THEN
    RAISE EXCEPTION 'Este usuário não está vinculado a esta empresa.';
  END IF;

  v_plan := CASE WHEN p_product = 'maestro' THEN 'maestro:event'
                 ELSE p_product::text || ':standard' END;

  IF p_event_id IS NOT NULL THEN
    EXECUTE format('SELECT name FROM %I.enrollment_events WHERE id = $1', p_product)
       INTO v_event_name
      USING p_event_id;
    IF v_event_name IS NULL THEN
      RAISE EXCEPTION 'Evento não encontrado no %.', p_product;
    END IF;

    IF p_product = 'maestro' AND EXISTS (
      SELECT 1 FROM maestro.paid_subscriptions WHERE user_id = p_user_id
    ) THEN
      RAISE EXCEPTION 'Este usuário tem assinatura paga do Maestro e não pode ser inscrito em evento do Maestro.';
    END IF;

    -- 1. Produto na empresa. Plano já ativo é mantido (não rebaixa um Maestro
    --    pago de outro sócio); revogado/expirado volta com o plano de evento.
    INSERT INTO shared.company_entitlements AS ce (company_id, product, plan_id, status, started_at)
    VALUES (p_company_id, p_product, v_plan, 'active', now())
    ON CONFLICT (company_id, product) DO UPDATE
       SET plan_id    = CASE WHEN ce.status IN ('active', 'trialing') THEN ce.plan_id
                             ELSE EXCLUDED.plan_id END,
           status     = 'active',
           updated_at = now();

    -- 2. Papel 'client' só se não houver papel no produto: uma 2ª linha
    --    quebraria o .maybeSingle() dos hooks de papel (use*Role).
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    SELECT p_user_id, p_product, 'client'
     WHERE NOT EXISTS (
       SELECT 1 FROM shared.user_roles_v2
        WHERE user_id = p_user_id AND product = p_product
     );

    -- 3. Inscrição. PK é user_id: trocar de evento = trocar o event_id.
    EXECUTE format(
      'INSERT INTO %I.event_enrollments AS e (user_id, event_id, enrolled_at)
       VALUES ($1, $2, now())
       ON CONFLICT (user_id) DO UPDATE
          SET event_id = EXCLUDED.event_id, enrolled_at = now()
        WHERE e.event_id IS DISTINCT FROM EXCLUDED.event_id', p_product)
      USING p_user_id, p_event_id;
  ELSE
    EXECUTE format('DELETE FROM %I.event_enrollments WHERE user_id = $1', p_product)
      USING p_user_id;

    -- Só o papel de cliente: admin/staff do produto não perde o papel aqui.
    DELETE FROM shared.user_roles_v2
     WHERE user_id = p_user_id
       AND product = p_product
       AND role = 'client';

    -- O entitlement é da empresa: fica se outro membro segue no produto.
    EXECUTE format(
      'SELECT count(*) FROM shared.users_companies uc
        WHERE uc.company_id = $1
          AND uc.user_id <> $2
          AND (EXISTS (SELECT 1 FROM %I.event_enrollments e WHERE e.user_id = uc.user_id)
               OR EXISTS (SELECT 1 FROM shared.user_roles_v2 r
                           WHERE r.user_id = uc.user_id AND r.product = $3))', p_product)
       INTO v_outros
      USING p_company_id, p_user_id, p_product;

    IF v_outros = 0 THEN
      UPDATE shared.company_entitlements
         SET status = 'revoked', updated_at = now()
       WHERE company_id = p_company_id
         AND product = p_product
         AND status IN ('active', 'trialing')
         AND (p_product <> 'maestro' OR plan_id = 'maestro:event');
    END IF;

    -- Segue entrando se a empresa manteve o produto (outro membro, ou Maestro pago).
    v_mantem_empresa := EXISTS (
      SELECT 1 FROM shared.company_entitlements
       WHERE company_id = p_company_id
         AND product = p_product
         AND status IN ('active', 'trialing')
    );
  END IF;

  RETURN jsonb_build_object(
    'product',                 p_product,
    'event_id',                p_event_id,
    'event_name',              v_event_name,
    'empresa_mantem_produto',  v_mantem_empresa
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_event_product(uuid, uuid, public.product_name, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_event_product(uuid, uuid, public.product_name, uuid) TO authenticated, service_role;
