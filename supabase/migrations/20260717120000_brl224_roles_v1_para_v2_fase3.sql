-- BRL-224 (DB Fase 3 — Roles): migra as FUNÇÕES DE BANCO que ainda leem/escrevem
-- as tabelas user_roles v1 para shared.user_roles_v2, e backfilla atlas/salus
-- (que nunca tiveram sync com a v2 — eram escritas direto).
--
-- Este PR migra escritas+leituras (app, edge functions e funções de banco).
-- Os 4 triggers dw_*user_roles* FICAM: mantêm shared/maestro.user_roles vivos
-- durante a observação (shared.verify_v2_sync() por alguns dias). O corte final
-- (drop dos triggers, view de compat e quarentena das tabelas v1) é um PR
-- separado, conforme o plano de consolidação.
--
-- Depois deste PR, atlas/salus.user_roles ficam paradas por design (nada mais
-- escreve nelas); morrem na quarentena do corte final.

-- ═══════════════════════════════════════════════════════════════════════════
-- 1. Higiene: remove linhas 'client' redundantes ao lado de linha não-client
--    do mesmo (user_id, product). A v1 era 1 linha por usuário (staff vence);
--    na v2 a PK (user_id, product, role) permite duplicidade que quebraria
--    leitores .maybeSingle() por produto.
-- ═══════════════════════════════════════════════════════════════════════════

DELETE FROM shared.user_roles_v2 c
USING shared.user_roles_v2 s
WHERE c.user_id = s.user_id
  AND c.product = s.product
  AND c.role = 'client'
  AND s.role <> 'client';

-- ═══════════════════════════════════════════════════════════════════════════
-- 2. Backfill atlas/salus → v2. Admin da v1 vence sobre client da v2; linhas
--    ausentes entram com o role mapeado (student→client).
-- ═══════════════════════════════════════════════════════════════════════════

-- 2a. upgrade: quem é admin na v1 e tem linha não-admin na v2 vira admin
--     (guard NOT EXISTS evita violar a PK quando a linha admin já existe).
UPDATE shared.user_roles_v2 v2
SET role = 'admin'
FROM atlas.user_roles ur
WHERE ur.user_id = v2.user_id
  AND v2.product = 'atlas'
  AND ur.role = 'admin'
  AND v2.role <> 'admin'
  AND NOT EXISTS (
    SELECT 1 FROM shared.user_roles_v2 x
    WHERE x.user_id = v2.user_id AND x.product = 'atlas' AND x.role = 'admin'
  );

UPDATE shared.user_roles_v2 v2
SET role = 'admin'
FROM salus.user_roles ur
WHERE ur.user_id = v2.user_id
  AND v2.product = 'salus'
  AND ur.role = 'admin'
  AND v2.role <> 'admin'
  AND NOT EXISTS (
    SELECT 1 FROM shared.user_roles_v2 x
    WHERE x.user_id = v2.user_id AND x.product = 'salus' AND x.role = 'admin'
  );

-- 2b. insere quem só existe na v1
INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
SELECT ur.user_id, 'atlas',
       CASE WHEN ur.role = 'admin' THEN 'admin' ELSE 'client' END::shared.app_role_v2,
       ur.created_at
FROM atlas.user_roles ur
WHERE NOT EXISTS (
  SELECT 1 FROM shared.user_roles_v2 v2
  WHERE v2.user_id = ur.user_id AND v2.product = 'atlas'
);

INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
SELECT ur.user_id, 'salus',
       CASE WHEN ur.role = 'admin' THEN 'admin' ELSE 'client' END::shared.app_role_v2,
       ur.created_at
FROM salus.user_roles ur
WHERE NOT EXISTS (
  SELECT 1 FROM shared.user_roles_v2 v2
  WHERE v2.user_id = ur.user_id AND v2.product = 'salus'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- 3. RPCs de acesso a produto: checagem de caller via v2 ('director' colapsa
--    em 'admin' na v2 — a lista admin/director/cs vira admin/cs).
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text" DEFAULT NULL::"text", "p_cs_user_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
    AS $$
DECLARE
  v_plan_id       uuid;
  v_company_id    uuid;
  v_engagement_id uuid;
  v_picked_cs     uuid;
BEGIN
  IF NOT shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','cs']::shared.app_role_v2[]) THEN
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

    IF NOT shared.has_role_v2(p_cs_user_id, 'vanguard', 'cs') THEN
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

CREATE OR REPLACE FUNCTION "public"."revoke_product_access"("p_user_id" "uuid", "p_product" "public"."product_name") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
    AS $$
DECLARE
  v_user_email  text;
BEGIN
  IF NOT shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','cs']::shared.app_role_v2[]) THEN
    RAISE EXCEPTION 'Only admin, director, or CS can revoke product access';
  END IF;

  UPDATE shared.product_access
     SET revoked_at = now()
   WHERE user_id  = p_user_id
     AND product  = p_product
     AND revoked_at IS NULL;

  UPDATE shared.user_entitlements
     SET status     = 'revoked',
         updated_at = now()
   WHERE user_id = p_user_id
     AND product = p_product
     AND status  = 'active';

  IF p_product = 'maestro' THEN
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');
  END IF;

  IF p_product = 'vanguard' THEN
    UPDATE public.companies c
       SET is_active = false
      FROM public.profiles p
     WHERE p.id         = p_user_id
       AND p.company_id = c.id
       AND c.is_active  = true;
  END IF;

  IF p_product = 'core' THEN
    SELECT email INTO v_user_email
      FROM public.profiles
     WHERE id = p_user_id;

    IF v_user_email IS NOT NULL THEN
      UPDATE core.leader_contacts
         SET removed_at = now(),
             status     = 'archived'
       WHERE LOWER(email) = LOWER(v_user_email)
         AND removed_at IS NULL;
    END IF;
  END IF;
END;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 4. Funções públicas/core que liam a v1
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION "core"."pick_next_cs"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'core', 'public', 'pg_temp'
    AS $$
  WITH cs_pool AS (
    SELECT ur.user_id, p.email
    FROM shared.user_roles_v2 ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.product = 'vanguard'
      AND ur.role = 'cs'
      AND p.is_active_core = true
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
$$;

CREATE OR REPLACE FUNCTION public.can_view_profile(_viewer_id uuid, _profile_id uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
  SELECT
    -- Próprio profile
    _viewer_id = _profile_id
    OR
    -- Staff vê todos os profiles (v2: qualquer role <> client, igual is_internal_staff)
    shared.is_staff_v2(_viewer_id)
    OR
    -- Cliente vê o chat_recipient da sua company (mantido — Vanguard)
    EXISTS (
      SELECT 1 FROM companies c
      WHERE c.chat_recipient_user_id = _profile_id
        AND c.id = (SELECT company_id FROM profiles WHERE id = _viewer_id)
    )
    OR
    -- Cliente vê profiles de consultores ativos (para agendamento + display)
    (
      EXISTS (
        SELECT 1 FROM shared.user_roles_v2 ur
        WHERE ur.user_id = _profile_id
          AND ur.product = 'vanguard'
          AND ur.role = 'consultant'
      )
      AND (SELECT is_active FROM profiles WHERE id = _profile_id) = true
    )
    OR
    -- CORE: dono vê profile do CS responsável (engagements.cs_user_id) — necessário
    -- pro widget de chat mostrar nome+foto do CS.
    EXISTS (
      SELECT 1
      FROM core.engagements e
      WHERE e.owner_user_id = _viewer_id
        AND e.cs_user_id = _profile_id
    )
    OR
    -- CORE: dono do engagement vê profiles dos seus líderes (ativos OU bloqueados).
    EXISTS (
      SELECT 1
      FROM core.engagement_participants ep
      JOIN core.engagements e ON e.id = ep.engagement_id
      WHERE ep.user_id = _profile_id
        AND e.owner_user_id = _viewer_id
    )
    OR
    -- Co-domínio: usuário vinculado a uma empresa (dono primário OU membro) vê o
    -- profile do DONO PRIMÁRIO dessa empresa (shared.profiles.company_id = C).
    -- Espelha shared.user_in_company / o modelo de co-domínio dinâmico — sem isso
    -- o membro abre o engajamento Core da empresa e vê "Dono: —".
    EXISTS (
      SELECT 1 FROM profiles owner_p
      WHERE owner_p.id = _profile_id
        AND owner_p.company_id IS NOT NULL
        AND shared.user_in_company(_viewer_id, owner_p.company_id)
    )
$function$;

CREATE OR REPLACE FUNCTION "public"."ensure_consulting_session"("p_company_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_session_id UUID;
  v_consultant_id UUID;
BEGIN
  -- Prefer a session that already has a v4+ AI report
  SELECT cs.id INTO v_session_id
  FROM consulting_sessions cs
  WHERE cs.company_id = p_company_id
    AND (cs.ai_insights->>'version')::int >= 4
  ORDER BY cs.session_date DESC NULLS LAST
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  -- Fall back to any existing session for this company
  SELECT cs.id INTO v_session_id
  FROM consulting_sessions cs
  WHERE cs.company_id = p_company_id
  ORDER BY cs.session_date DESC NULLS LAST
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  -- No session exists — create one
  -- Find first active consultant
  SELECT ur.user_id INTO v_consultant_id
  FROM shared.user_roles_v2 ur
  WHERE ur.product = 'vanguard'
    AND ur.role = 'consultant'
  LIMIT 1;

  IF v_consultant_id IS NULL THEN
    -- Fall back to admin if no consultant exists
    SELECT ur.user_id INTO v_consultant_id
    FROM shared.user_roles_v2 ur
    WHERE ur.product = 'vanguard'
      AND ur.role = 'admin'
    LIMIT 1;
  END IF;

  INSERT INTO consulting_sessions (
    company_id, consultant_id, session_date, status, session_type
  ) VALUES (
    p_company_id, v_consultant_id, CURRENT_DATE, 'scheduled', 'devolutiva'
  )
  RETURNING id INTO v_session_id;

  RETURN v_session_id;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."record_client_self_access"() RETURNS void
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT shared.has_role_v2(auth.uid(), 'vanguard', 'client') THEN
    RETURN;
  END IF;

  UPDATE shared.profiles
  SET last_client_seen_at = now()
  WHERE id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) RETURNS TABLE("company_id" "uuid", "last_sign_in_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT p.company_id, MAX(p.last_client_seen_at)::timestamptz
    FROM shared.profiles p
    JOIN shared.user_roles_v2 ur
      ON ur.user_id = p.id AND ur.product = 'vanguard' AND ur.role = 'client'
    WHERE p.company_id = ANY(p_company_ids)
    GROUP BY p.company_id;
END;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 5. Funções maestro
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION "maestro"."ensure_user_role"() RETURNS "maestro"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public'
    AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_role_v2 shared.app_role_v2;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT role INTO v_role_v2
  FROM shared.user_roles_v2
  WHERE user_id = v_user_id AND product = 'maestro'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;
  IF v_role_v2 IS NOT NULL THEN
    RETURN CASE WHEN v_role_v2 = 'admin'
                THEN 'admin'::maestro.app_role
                ELSE 'student'::maestro.app_role END;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'maestro'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'maestro', 'client')
  ON CONFLICT DO NOTHING;

  RETURN 'student'::maestro.app_role;
END;
$$;

COMMENT ON FUNCTION "maestro"."ensure_user_role"() IS 'Returns the caller''s maestro role (v2 vocabulary mapped back to admin/student), creating a default ''client'' row in shared.user_roles_v2 if the caller has an active shared.product_access entry for product=''maestro'' but no role row yet.';

CREATE OR REPLACE FUNCTION "maestro"."get_role"() RETURNS "maestro"."app_role"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
  SELECT CASE WHEN role = 'admin'
              THEN 'admin'::maestro.app_role
              ELSE 'student'::maestro.app_role END
  FROM shared.user_roles_v2
  WHERE user_id = auth.uid() AND product = 'maestro'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION "maestro"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = now()
  WHERE user_id = ANY(p_user_ids)
    AND product = 'maestro'
    AND revoked_at IS NULL;

  DELETE FROM shared.user_roles_v2
  WHERE user_id = ANY(p_user_ids)
    AND product = 'maestro'
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

CREATE OR REPLACE FUNCTION "maestro"."restore_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only Maestro admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM maestro.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  -- Un-revoke any soft-deleted product_access. Row guaranteed to exist if
  -- the user was previously revoked via revoke_event_users_access; for users
  -- whose row predates the cohort table or was deleted, the UPDATE simply
  -- matches nothing and we re-insert below.
  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'maestro';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'maestro', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  -- Re-grant the maestro role. Admins keep their row (NOT EXISTS por produto —
  -- um upsert cego na PK (user,product,role) criaria linha client ao lado).
  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  SELECT u, 'maestro', 'client'
  FROM unnest(v_user_ids) AS u
  WHERE NOT EXISTS (
    SELECT 1 FROM shared.user_roles_v2 v2
    WHERE v2.user_id = u AND v2.product = 'maestro'
  );

  RETURN array_length(v_user_ids, 1);
END;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 6. Funções atlas
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION "atlas"."ensure_user_role"() RETURNS "atlas"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public'
    AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role_v2         shared.app_role_v2;
  v_is_global_admin boolean;
  v_email           text;
  v_full_name       text;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  SELECT role INTO v_role_v2
  FROM shared.user_roles_v2
  WHERE user_id = v_user_id AND product = 'atlas'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;
  IF v_role_v2 IS NOT NULL THEN
    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO atlas.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;
    RETURN CASE WHEN v_role_v2 = 'admin'
                THEN 'admin'::atlas.app_role
                ELSE 'student'::atlas.app_role END;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  IF v_is_global_admin THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    VALUES (v_user_id, 'atlas', 'admin')
    ON CONFLICT DO NOTHING;

    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO atlas.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;

    RETURN 'admin'::atlas.app_role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'atlas'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'atlas', 'client')
  ON CONFLICT DO NOTHING;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
    INTO v_email, v_full_name
  FROM auth.users WHERE id = v_user_id;
  INSERT INTO atlas.business_profiles (user_id, email, full_name)
  VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
  ON CONFLICT (user_id) DO NOTHING;

  RETURN 'student'::atlas.app_role;
END;
$$;

COMMENT ON FUNCTION "atlas"."ensure_user_role"() IS 'Self-heal RPC. Returns the caller''s atlas role from shared.user_roles_v2 (v2 vocabulary mapped back to admin/student); if missing, provisions ''admin'' for global admins (any role=admin in v2) and ''client'' for users with an active atlas entitlement. Otherwise returns NULL.';

CREATE OR REPLACE FUNCTION "atlas"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = now()
  WHERE user_id = ANY(p_user_ids)
    AND product = 'atlas'
    AND revoked_at IS NULL;

  DELETE FROM shared.user_roles_v2
  WHERE user_id = ANY(p_user_ids)
    AND product = 'atlas'
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

CREATE OR REPLACE FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only Atlas admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM atlas.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'atlas';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'atlas', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  SELECT u, 'atlas', 'client'
  FROM unnest(v_user_ids) AS u
  WHERE NOT EXISTS (
    SELECT 1 FROM shared.user_roles_v2 v2
    WHERE v2.user_id = u AND v2.product = 'atlas'
  );

  RETURN array_length(v_user_ids, 1);
END;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 7. Funções salus (espelho das atlas)
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION "salus"."ensure_user_role"() RETURNS "salus"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public'
    AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role_v2         shared.app_role_v2;
  v_is_global_admin boolean;
  v_email           text;
  v_full_name       text;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  SELECT role INTO v_role_v2
  FROM shared.user_roles_v2
  WHERE user_id = v_user_id AND product = 'salus'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;
  IF v_role_v2 IS NOT NULL THEN
    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO salus.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;
    RETURN CASE WHEN v_role_v2 = 'admin'
                THEN 'admin'::salus.app_role
                ELSE 'student'::salus.app_role END;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  IF v_is_global_admin THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    VALUES (v_user_id, 'salus', 'admin')
    ON CONFLICT DO NOTHING;

    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO salus.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;

    RETURN 'admin'::salus.app_role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'salus'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'salus', 'client')
  ON CONFLICT DO NOTHING;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
    INTO v_email, v_full_name
  FROM auth.users WHERE id = v_user_id;
  INSERT INTO salus.business_profiles (user_id, email, full_name)
  VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
  ON CONFLICT (user_id) DO NOTHING;

  RETURN 'student'::salus.app_role;
END;
$$;

COMMENT ON FUNCTION "salus"."ensure_user_role"() IS 'Self-heal RPC. Returns the caller''s salus role from shared.user_roles_v2 (v2 vocabulary mapped back to admin/student); if missing, provisions ''admin'' for global admins (any role=admin in v2) and ''client'' for users with an active salus entitlement. Otherwise returns NULL.';

CREATE OR REPLACE FUNCTION "salus"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = now()
  WHERE user_id = ANY(p_user_ids)
    AND product = 'salus'
    AND revoked_at IS NULL;

  DELETE FROM shared.user_roles_v2
  WHERE user_id = ANY(p_user_ids)
    AND product = 'salus'
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

CREATE OR REPLACE FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT salus.is_admin() THEN
    RAISE EXCEPTION 'Only Salus admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM salus.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'salus';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'salus', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  SELECT u, 'salus', 'client'
  FROM unnest(v_user_ids) AS u
  WHERE NOT EXISTS (
    SELECT 1 FROM shared.user_roles_v2 v2
    WHERE v2.user_id = u AND v2.product = 'salus'
  );

  RETURN array_length(v_user_ids, 1);
END;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 8. Policies e helper que referenciavam a v1 diretamente (auditoria
--    pg_policies/pg_proc). dw_v2_to_* seguem tocando a v1 de propósito.
-- ═══════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Staff can manage products" ON "public"."products";
CREATE POLICY "Staff can manage products" ON "public"."products"
  USING (shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','consultant','cs']::shared.app_role_v2[]))
  WITH CHECK (shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','consultant','cs']::shared.app_role_v2[]));

DROP POLICY IF EXISTS "Staff can manage company_products" ON "public"."company_products";
CREATE POLICY "Staff can manage company_products" ON "public"."company_products"
  USING (shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','consultant','cs']::shared.app_role_v2[]))
  WITH CHECK (shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','consultant','cs']::shared.app_role_v2[]));

CREATE OR REPLACE FUNCTION public.can_manage_match_tags(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT shared.has_any_role_v2(_user_id, 'vanguard', ARRAY['admin','cs','consultant']::shared.app_role_v2[])
$function$;
