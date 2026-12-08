-- Unificação de entitlements — Fase 2 (TI-390):
-- company_entitlements vira a fonte da verdade de "essa empresa tem tal
-- produto"; o gate de acesso passa a ser users_companies ⋈ company_entitlements.
--
-- ROLLBACK (se necessário): reverter a branch e restaurar o estado anterior:
--   1. ALTER TABLE quarantine._shared_product_access_fase2_20260730
--        SET SCHEMA shared;  ALTER TABLE shared._shared_product_access_fase2_20260730
--        RENAME TO product_access;  (idem para user_entitlements e
--        company_members; renomear de volta constraints/índices _pa_f2_* /
--        _ue_f2_* / _cm_f2_*)
--   2. TRUNCATE shared.company_entitlements; INSERT INTO shared.company_entitlements
--        SELECT * FROM quarantine._shared_company_entitlements_fase2_20260730;
--   3. Recriar funções/triggers com os corpos antigos (estão nas migrações
--      anteriores; nenhum corpo antigo é destruído — só substituído).
--
-- O que muda:
--   * Rebuild de company_entitlements a partir de product_access (dono →
--     empresa primária) + tríades da Fase 1 (empresas adicionais), corrigindo
--     status e cobrindo os 496 pares faltantes medidos em prod.
--   * has_product_access / get_my_products / get_company_products /
--     has_active_entitlement / maestro.has_access etc. reescritos para o
--     modelo por empresa. Staff (is_internal_staff) tem bypass — os 14 staff
--     com linhas em product_access dependiam delas só por redundância.
--   * grant/revoke ganham a forma canônica POR EMPRESA
--     (grant_company_product / revoke_company_product); as RPCs por usuário
--     viram wrappers (resolvem a empresa; exigem p_company_id quando o
--     usuário tem mais de uma).
--   * 9 triggers dw_* e verify_v2_sync removidos.
--   * product_access, user_entitlements e company_members ARQUIVADAS em
--     quarantine (tabela inteira movida = backup integral), SEM views de
--     compat — todo leitor consulta users_companies ⋈ company_entitlements.

-- ===========================================================================
-- (00) Locks upfront em ordem canônica (mesma justificativa da Fase 1 — o
--      deadlock 40P01 da 1ª aplicação): todas as tabelas que recebem DDL
--      nesta migração (drop de triggers dw_*, SET SCHEMA, rebuild).
-- ===========================================================================
-- Em DO block: o runner pode aplicar statements em autocommit (reset local),
-- onde LOCK nu falha; dentro da transação única do apply de prod, os locks
-- adquiridos aqui persistem até o commit da migração.
DO $lock$ BEGIN
  LOCK TABLE shared.profiles, shared.companies, shared.users_companies,
  shared.company_entitlements, shared.product_access, shared.user_entitlements,
  shared.company_members, public.company_team_members, core.engagements,
  core.engagement_participants, maestro.event_enrollments, maestro.subscriptions,
  maestro.paid_subscriptions
    IN ACCESS EXCLUSIVE MODE;
END $lock$;

-- ===========================================================================
-- (0) Snapshot de company_entitlements (a única das 4 tabelas alterada
--     in-place; as outras 3 são movidas inteiras para quarantine no passo 7).
-- ===========================================================================
CREATE SCHEMA IF NOT EXISTS quarantine;

CREATE TABLE IF NOT EXISTS quarantine._shared_company_entitlements_fase2_20260730 AS
  SELECT * FROM shared.company_entitlements;
COMMENT ON TABLE quarantine._shared_company_entitlements_fase2_20260730 IS
  'TI-390 Fase 2: snapshot integral de shared.company_entitlements antes do rebuild (2026-07-30). Restore: TRUNCATE + INSERT SELECT. Política: ~30 dias sem regressão em prod → drop.';

-- ===========================================================================
-- (1) Rebuild de company_entitlements.
--     Conjunto-alvo de pares (empresa, produto) ativos:
--       a) produtos ativos do(s) dono(s) → empresa primária (profiles.company_id);
--       b) tríades da Fase 1 (empresas adicionais) ainda respaldadas por um
--          grant ativo do usuário vinculado.
--     plan_id: plano ativo em user_entitlements do dono quando houver; senão
--     maestro:event para maestro (coorte de evento) e <produto>:standard para
--     o resto.
-- ===========================================================================
CREATE TEMP TABLE _f2_alvo ON COMMIT DROP AS
  SELECT company_id, product, min(granted_at) AS started_at
  FROM (
    SELECT pr.company_id, pa.product, pa.granted_at
      FROM shared.product_access pa
      JOIN shared.profiles pr ON pr.id = pa.user_id
     WHERE pa.revoked_at IS NULL AND pr.company_id IS NOT NULL
    UNION ALL
    SELECT s.company_id, s.product, s.granted_at
      FROM quarantine._shared_company_products_fase1_20260730 s
      JOIN shared.product_access pa
        ON pa.user_id = s.user_id AND pa.product = s.product AND pa.revoked_at IS NULL
  ) x
  GROUP BY 1, 2;

INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
SELECT a.company_id,
       a.product,
       COALESCE(
         (SELECT ue.plan_id
            FROM shared.user_entitlements ue
            JOIN shared.profiles pr ON pr.id = ue.user_id
           WHERE pr.company_id = a.company_id
             AND ue.product = a.product
             AND ue.status = 'active'
           ORDER BY ue.started_at
           LIMIT 1),
         CASE WHEN a.product = 'maestro' THEN 'maestro:event'
              ELSE a.product::text || ':standard' END
       ),
       'active',
       a.started_at
FROM _f2_alvo a
ON CONFLICT (company_id, product)
DO UPDATE SET status = 'active', updated_at = now();

-- Linhas ativas sem respaldo no conjunto-alvo (20 em prod) perdem o status.
UPDATE shared.company_entitlements ce
   SET status = 'revoked', updated_at = now()
 WHERE ce.status IN ('active', 'trialing')
   AND NOT EXISTS (
     SELECT 1 FROM _f2_alvo a
     WHERE a.company_id = ce.company_id AND a.product = ce.product
   );

-- Policy de leitura do cliente: pertença (users_companies), não mais
-- company_members (que é arquivada abaixo).
DROP POLICY IF EXISTS "company_entitlements: members can read own company" ON shared.company_entitlements;
CREATE POLICY "company_entitlements: members can read own company"
  ON shared.company_entitlements
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM shared.users_companies uc
    WHERE uc.company_id = company_entitlements.company_id
      AND uc.user_id = auth.uid()
  ));

-- ===========================================================================
-- (2) Gate por empresa: funções de acesso reescritas.
-- ===========================================================================
CREATE OR REPLACE FUNCTION shared.has_product_access(_user_id uuid, _product public.product_name)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM shared.users_companies uc
    JOIN shared.company_entitlements ce
      ON ce.company_id = uc.company_id AND ce.product = _product
    WHERE uc.user_id = _user_id
      AND ce.status IN ('active', 'trialing')
  ) OR public.is_internal_staff(_user_id);
$$;

COMMENT ON FUNCTION shared.has_product_access(uuid, public.product_name) IS
  'Fase 2 TI-390: acesso = pertença (users_companies) ⋈ entitlement ativo da empresa (company_entitlements). Staff interno tem bypass (antes dependia de linhas redundantes em product_access).';

-- Overload sem usuário permanece um wrapper (corpo idêntico, redefinido por clareza).
CREATE OR REPLACE FUNCTION shared.has_product_access(_product public.product_name)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT shared.has_product_access(auth.uid(), _product);
$$;

CREATE OR REPLACE FUNCTION shared.has_active_entitlement(_user_id uuid, _product public.product_name)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM shared.users_companies uc
    JOIN shared.company_entitlements ce
      ON ce.company_id = uc.company_id AND ce.product = _product
    WHERE uc.user_id = _user_id
      AND ce.status IN ('active', 'trialing')
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_products()
 RETURNS SETOF public.product_name
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  -- Staff interno enxerga todos os produtos (antes: linhas próprias em
  -- product_access, redundantes com o role).
  SELECT p FROM unnest(enum_range(NULL::public.product_name)) p
  WHERE public.is_internal_staff(auth.uid())
  UNION
  SELECT DISTINCT ce.product
  FROM shared.users_companies uc
  JOIN shared.company_entitlements ce ON ce.company_id = uc.company_id
  WHERE uc.user_id = auth.uid()
    AND ce.status IN ('active', 'trialing');
$$;

CREATE OR REPLACE FUNCTION public.get_company_products(p_company_id uuid)
 RETURNS SETOF public.product_name
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  -- Fase 2 TI-390: produtos DA EMPRESA (company_entitlements), não mais os
  -- produtos do dono. Visível para membros da empresa e staff interno.
  SELECT ce.product
  FROM shared.company_entitlements ce
  WHERE ce.company_id = p_company_id
    AND ce.status IN ('active', 'trialing')
    AND (
      public.is_internal_staff(auth.uid())
      OR EXISTS (
        SELECT 1 FROM shared.users_companies uc
        WHERE uc.company_id = p_company_id AND uc.user_id = auth.uid()
      )
    );
$$;

CREATE OR REPLACE FUNCTION maestro.has_access()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'maestro', 'public', 'pg_temp'
AS $$
  -- has_active_entitlement já é por empresa: cobre dono e sócios diretamente.
  SELECT EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = auth.uid() AND product = 'maestro')
    OR shared.has_active_entitlement(auth.uid(), 'maestro'::public.product_name);
$$;

CREATE OR REPLACE FUNCTION maestro.same_workspace(_viewer uuid, _owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT _viewer = _owner OR EXISTS (
    SELECT 1
    FROM shared.users_companies v
    JOIN shared.users_companies o USING (company_id)
    WHERE v.user_id = _viewer AND o.user_id = _owner
  );
$$;

CREATE OR REPLACE FUNCTION maestro.get_workspace_member_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT auth.uid()
  UNION
  SELECT m.user_id
  FROM shared.users_companies my
  JOIN shared.users_companies m USING (company_id)
  WHERE my.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION maestro.company_subscriber_id(_company uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'maestro', 'shared', 'public', 'pg_temp'
AS $$
  SELECT ps.user_id
    FROM maestro.paid_subscriptions ps
   WHERE ps.user_id IN (
           SELECT uc.user_id FROM shared.users_companies uc WHERE uc.company_id = _company
         )
   ORDER BY ps.created_at
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION core.is_engagement_owner(_user_id uuid, _engagement_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'shared', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM core.engagements e
    WHERE e.id = _engagement_id
      AND (
        e.owner_user_id = _user_id
        -- co-propriedade dinâmica: qualquer membro da empresa do engajamento
        OR EXISTS (
          SELECT 1 FROM shared.users_companies uc
          WHERE uc.company_id = e.company_id AND uc.user_id = _user_id
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION shared.user_in_company(_user_id uuid, _company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.users_companies uc
    WHERE uc.user_id = _user_id AND uc.company_id = _company_id
  );
$$;

-- Sem distinção dono↔membro (decisão Fase 0): "own" = pertença.
CREATE OR REPLACE FUNCTION shared.user_owns_company(_user_id uuid, _company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT shared.user_in_company(_user_id, _company_id);
$$;

CREATE OR REPLACE FUNCTION shared.user_has_company_access(_user_id uuid, _company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
  SELECT
    public.is_internal_staff(_user_id)
    OR EXISTS (
      SELECT 1 FROM shared.users_companies uc
      WHERE uc.company_id = _company_id AND uc.user_id = _user_id
    )
    OR EXISTS (
      SELECT 1 FROM public.company_team_members
      WHERE company_id = _company_id AND user_id = _user_id
    );
$$;

-- get_event_origins: some a perna de user_entitlements (arquivada); os
-- event_enrollments por produto continuam cobrindo a origem.
CREATE OR REPLACE FUNCTION shared.get_event_origins(p_user_ids uuid[])
 RETURNS TABLE(user_id uuid, origin text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select o.user_id, o.origin
  from (
    select u.id as user_id,
      coalesce(
        case u.raw_user_meta_data->>'enrolled_via'
          when 'atlas_event' then 'atlas'
          when 'salus_event' then 'pulso'
          when 'maestro_event' then 'maestro'
        end,
        case when exists (
          select 1 from atlas.event_enrollments e where e.user_id = u.id
        ) then 'atlas' end,
        case when exists (
          select 1 from salus.event_enrollments e where e.user_id = u.id
        ) then 'pulso' end,
        case when exists (
          select 1 from maestro.event_enrollments e where e.user_id = u.id
        ) then 'maestro' end
      ) as origin
    from auth.users u
    where u.id = any(p_user_ids)
      and public.is_internal_staff(auth.uid())
  ) o
  where o.origin is not null
$$;

-- ===========================================================================
-- (3) ensure_user_role (atlas/maestro/salus): o degrau "tem entitlement mas
--     ainda não tem role" passa a checar o gate por empresa.
--     _revoke_users_access_internal / restore_event_users_access: operam
--     sobre os entitlements das empresas dos usuários do evento (coortes de
--     evento têm empresa própria criada no enroll).
-- ===========================================================================
CREATE OR REPLACE FUNCTION atlas.ensure_user_role()
 RETURNS atlas.app_role
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'atlas', 'shared', 'public'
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

  -- Gate por empresa (Fase 2 TI-390) — sem o bypass de staff: staff caiu nos
  -- ramos acima.
  IF NOT shared.has_active_entitlement(v_user_id, 'atlas'::public.product_name) THEN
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

CREATE OR REPLACE FUNCTION maestro.ensure_user_role()
 RETURNS maestro.app_role
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'maestro', 'shared', 'public'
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

  IF NOT shared.has_active_entitlement(v_user_id, 'maestro'::public.product_name) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'maestro', 'client')
  ON CONFLICT DO NOTHING;

  RETURN 'student'::maestro.app_role;
END;
$$;

CREATE OR REPLACE FUNCTION salus.ensure_user_role()
 RETURNS salus.app_role
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'salus', 'shared', 'public'
AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role_v2         shared.app_role_v2;
  v_is_global_admin boolean;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  SELECT role INTO v_role_v2
  FROM shared.user_roles_v2
  WHERE user_id = v_user_id AND product = 'salus'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;
  IF v_role_v2 IS NOT NULL THEN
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
    RETURN 'admin'::salus.app_role;
  END IF;

  IF NOT shared.has_active_entitlement(v_user_id, 'salus'::public.product_name) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'salus', 'client')
  ON CONFLICT DO NOTHING;

  RETURN 'student'::salus.app_role;
END;
$$;

-- Revoke/restore de coortes de evento: entitlements das empresas dos usuários.
CREATE OR REPLACE FUNCTION atlas._revoke_users_access_internal(p_user_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'atlas', 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.company_entitlements ce
     SET status = 'revoked', updated_at = now()
   WHERE ce.product = 'atlas'
     AND ce.status IN ('active', 'trialing')
     AND ce.company_id IN (
       SELECT uc.company_id FROM shared.users_companies uc
       WHERE uc.user_id = ANY(p_user_ids)
     );

  DELETE FROM shared.user_roles_v2
  WHERE user_id = ANY(p_user_ids)
    AND product = 'atlas'
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

CREATE OR REPLACE FUNCTION maestro._revoke_users_access_internal(p_user_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'maestro', 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.company_entitlements ce
     SET status = 'revoked', updated_at = now()
   WHERE ce.product = 'maestro'
     AND ce.status IN ('active', 'trialing')
     AND ce.company_id IN (
       SELECT uc.company_id FROM shared.users_companies uc
       WHERE uc.user_id = ANY(p_user_ids)
     );

  DELETE FROM shared.user_roles_v2
  WHERE user_id = ANY(p_user_ids)
    AND product = 'maestro'
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

CREATE OR REPLACE FUNCTION salus._revoke_users_access_internal(p_user_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'salus', 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.company_entitlements ce
     SET status = 'revoked', updated_at = now()
   WHERE ce.product = 'salus'
     AND ce.status IN ('active', 'trialing')
     AND ce.company_id IN (
       SELECT uc.company_id FROM shared.users_companies uc
       WHERE uc.user_id = ANY(p_user_ids)
     );

  DELETE FROM shared.user_roles_v2
  WHERE user_id = ANY(p_user_ids)
    AND product = 'salus'
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

CREATE OR REPLACE FUNCTION atlas.restore_event_users_access(p_event_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'atlas', 'shared', 'public', 'pg_temp'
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

  INSERT INTO shared.company_entitlements (company_id, product, plan_id, status)
  SELECT DISTINCT uc.company_id, 'atlas', 'atlas:standard', 'active'
    FROM shared.users_companies uc
   WHERE uc.user_id = ANY(v_user_ids)
  ON CONFLICT (company_id, product)
  DO UPDATE SET status = 'active', updated_at = now();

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

CREATE OR REPLACE FUNCTION maestro.restore_event_users_access(p_event_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'maestro', 'shared', 'public', 'pg_temp'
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

  INSERT INTO shared.company_entitlements (company_id, product, plan_id, status)
  SELECT DISTINCT uc.company_id, 'maestro', 'maestro:event', 'active'
    FROM shared.users_companies uc
   WHERE uc.user_id = ANY(v_user_ids)
  ON CONFLICT (company_id, product)
  DO UPDATE SET status = 'active', updated_at = now();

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

CREATE OR REPLACE FUNCTION salus.restore_event_users_access(p_event_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'salus', 'shared', 'public', 'pg_temp'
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

  INSERT INTO shared.company_entitlements (company_id, product, plan_id, status)
  SELECT DISTINCT uc.company_id, 'salus', 'salus:standard', 'active'
    FROM shared.users_companies uc
   WHERE uc.user_id = ANY(v_user_ids)
  ON CONFLICT (company_id, product)
  DO UPDATE SET status = 'active', updated_at = now();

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

-- tg_sync_vanguard_access_with_company: liga/desliga o entitlement vanguard
-- DA empresa quando companies.is_active muda.
CREATE OR REPLACE FUNCTION public.tg_sync_vanguard_access_with_company()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    IF NEW.is_active = false THEN
      UPDATE shared.company_entitlements ce
         SET status = 'revoked', updated_at = now()
       WHERE ce.company_id = NEW.id
         AND ce.product = 'vanguard'
         AND ce.status IN ('active', 'trialing');
    ELSE
      UPDATE shared.company_entitlements ce
         SET status = 'active', updated_at = now()
       WHERE ce.company_id = NEW.id
         AND ce.product = 'vanguard'
         AND ce.status = 'revoked';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ===========================================================================
-- (4) Grant/revoke: forma canônica POR EMPRESA + wrappers por usuário.
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.grant_company_product(
  p_company_id uuid,
  p_product public.product_name,
  p_plan_code text DEFAULT NULL,
  p_cs_user_id uuid DEFAULT NULL,
  p_owner_user_id uuid DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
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
  'Fase 2 TI-390: concede um produto A UMA EMPRESA (company_entitlements). Forma canônica de grant; grant_product_access(user, ...) é wrapper que resolve a empresa do usuário.';

GRANT EXECUTE ON FUNCTION public.grant_company_product(uuid, public.product_name, text, uuid, uuid)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.revoke_company_product(
  p_company_id uuid,
  p_product public.product_name
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
AS $$
BEGIN
  IF NOT shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','cs']::shared.app_role_v2[]) THEN
    RAISE EXCEPTION 'Only admin, director, or CS can revoke product access';
  END IF;

  UPDATE shared.company_entitlements ce
     SET status = 'revoked', updated_at = now()
   WHERE ce.company_id = p_company_id
     AND ce.product = p_product
     AND ce.status IN ('active', 'trialing');

  IF p_product = 'vanguard' THEN
    UPDATE public.companies c
       SET is_active = false
     WHERE c.id = p_company_id
       AND c.is_active = true;
  END IF;
END;
$$;

COMMENT ON FUNCTION public.revoke_company_product IS
  'Fase 2 TI-390: revoga um produto DE UMA EMPRESA (company_entitlements). revoke_product_access(user, ...) é wrapper por usuário e mantém os efeitos colaterais por pessoa (maestro billing, core leader_contacts).';

GRANT EXECUTE ON FUNCTION public.revoke_company_product(uuid, public.product_name)
  TO authenticated, service_role;

-- Wrappers por usuário (assinaturas antigas ganham p_company_id opcional).
DROP FUNCTION IF EXISTS public.grant_product_access(uuid, public.product_name, text, uuid);

CREATE OR REPLACE FUNCTION public.grant_product_access(
  p_user_id uuid,
  p_product public.product_name,
  p_plan_code text DEFAULT NULL,
  p_cs_user_id uuid DEFAULT NULL,
  p_company_id uuid DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
AS $$
DECLARE
  v_company uuid := p_company_id;
  v_count   int;
BEGIN
  IF v_company IS NULL THEN
    SELECT count(*) INTO v_count FROM shared.users_companies WHERE user_id = p_user_id;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'Cliente sem empresa vinculada. Vincule em /admin/empresas antes de liberar produtos.';
    ELSIF v_count > 1 THEN
      RAISE EXCEPTION 'Usuário vinculado a % empresas; informe p_company_id para escolher qual recebe o produto.', v_count;
    END IF;
    SELECT company_id INTO v_company FROM shared.users_companies WHERE user_id = p_user_id;
  ELSIF NOT EXISTS (
    SELECT 1 FROM shared.users_companies
    WHERE user_id = p_user_id AND company_id = v_company
  ) THEN
    RAISE EXCEPTION 'O usuário não está vinculado à empresa informada.';
  END IF;

  PERFORM public.grant_company_product(v_company, p_product, p_plan_code, p_cs_user_id, p_user_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.grant_product_access(uuid, public.product_name, text, uuid, uuid)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.revoke_product_access(
  p_user_id uuid,
  p_product public.product_name,
  p_company_id uuid DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
AS $$
DECLARE
  v_company    uuid := p_company_id;
  v_count      int;
  v_user_email text;
BEGIN
  IF NOT shared.has_any_role_v2(auth.uid(), 'vanguard', ARRAY['admin','cs']::shared.app_role_v2[]) THEN
    RAISE EXCEPTION 'Only admin, director, or CS can revoke product access';
  END IF;

  IF v_company IS NULL THEN
    SELECT count(*) INTO v_count FROM shared.users_companies WHERE user_id = p_user_id;
    IF v_count > 1 THEN
      RAISE EXCEPTION 'Usuário vinculado a % empresas; informe p_company_id para escolher de qual revogar.', v_count;
    END IF;
    SELECT company_id INTO v_company FROM shared.users_companies WHERE user_id = p_user_id;
  END IF;

  IF v_company IS NOT NULL THEN
    PERFORM public.revoke_company_product(v_company, p_product);
  END IF;

  -- Efeitos colaterais por usuário (comportamento pré-Fase 2 preservado).
  IF p_product = 'maestro' THEN
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');
  END IF;

  IF p_product = 'core' THEN
    SELECT email INTO v_user_email
      FROM shared.profiles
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

GRANT EXECUTE ON FUNCTION public.revoke_product_access(uuid, public.product_name, uuid)
  TO authenticated, service_role;

-- ===========================================================================
-- (5) Morte dos triggers dual-write do modelo v2 e da verify_v2_sync.
--     Os escritores agora são explícitos (RPCs acima + edge functions).
-- ===========================================================================
DROP TRIGGER IF EXISTS "dw_product_access_to_entitlements" ON shared.product_access;
DROP TRIGGER IF EXISTS "dw_profile_company_id_to_members" ON shared.profiles;
DROP TRIGGER IF EXISTS "dw_company_team_members_to_members" ON public.company_team_members;
DROP TRIGGER IF EXISTS "dw_engagement_participants_to_members" ON core.engagement_participants;
DROP TRIGGER IF EXISTS "dw_event_enrollments_to_entitlements" ON maestro.event_enrollments;
DROP TRIGGER IF EXISTS "dw_maestro_subscriptions_to_entitlements" ON maestro.subscriptions;
DROP TRIGGER IF EXISTS "dw_paid_subscriptions_to_entitlements" ON maestro.paid_subscriptions;
DROP TRIGGER IF EXISTS "dw_companies_to_entitlements" ON shared.companies;
DROP TRIGGER IF EXISTS "dw_core_engagements_to_entitlements" ON core.engagements;

DROP FUNCTION IF EXISTS shared.dw_product_access_to_entitlements();
DROP FUNCTION IF EXISTS shared.dw_profile_company_id_to_members();
DROP FUNCTION IF EXISTS shared.dw_company_team_members_to_members();
DROP FUNCTION IF EXISTS shared.dw_engagement_participants_to_members();
DROP FUNCTION IF EXISTS shared.dw_event_enrollments_to_entitlements();
DROP FUNCTION IF EXISTS shared.dw_maestro_subscriptions_to_entitlements();
DROP FUNCTION IF EXISTS shared.dw_paid_subscriptions_to_entitlements();
DROP FUNCTION IF EXISTS shared.dw_companies_to_entitlements();
DROP FUNCTION IF EXISTS shared.dw_core_engagements_to_entitlements();

DROP FUNCTION IF EXISTS shared.verify_v2_sync();

-- ===========================================================================
-- (6) Arquiva product_access, user_entitlements e company_members em
--     quarantine (tabela INTEIRA = backup integral; restore = SET SCHEMA de
--     volta). Renomeia constraints/índices antes (memória: SET SCHEMA leva
--     índices juntos e colide com homônimos já arquivados).
-- ===========================================================================
ALTER TABLE shared.product_access RENAME CONSTRAINT product_access_pkey TO _pa_f2_20260730_pkey;
ALTER TABLE shared.product_access RENAME CONSTRAINT product_access_user_id_product_key TO _pa_f2_20260730_user_product_key;
ALTER TABLE shared.product_access SET SCHEMA quarantine;
ALTER TABLE quarantine.product_access RENAME TO _shared_product_access_fase2_20260730;
COMMENT ON TABLE quarantine._shared_product_access_fase2_20260730 IS
  'TI-390 Fase 2: shared.product_access arquivada em 2026-07-30 (gate migrou para users_companies ⋈ company_entitlements). Restore: SET SCHEMA shared + RENAME TO product_access + renomear constraints _pa_f2_*. Política: ~30 dias sem regressão → drop.';

ALTER TABLE shared.user_entitlements RENAME CONSTRAINT user_entitlements_pkey TO _ue_f2_20260730_pkey;
ALTER TABLE shared.user_entitlements RENAME CONSTRAINT user_entitlements_user_id_product_key TO _ue_f2_20260730_user_product_key;
ALTER INDEX shared.user_entitlements_active_idx RENAME TO _ue_f2_20260730_active_idx;
ALTER TABLE shared.user_entitlements SET SCHEMA quarantine;
ALTER TABLE quarantine.user_entitlements RENAME TO _shared_user_entitlements_fase2_20260730;
COMMENT ON TABLE quarantine._shared_user_entitlements_fase2_20260730 IS
  'TI-390 Fase 2: shared.user_entitlements arquivada em 2026-07-30 (plan por empresa vive em company_entitlements.plan_id). Restore: SET SCHEMA shared + RENAME + constraints _ue_f2_*. Política: ~30 dias sem regressão → drop.';

ALTER TABLE shared.company_members RENAME CONSTRAINT company_members_pkey TO _cm_f2_20260730_pkey;
ALTER INDEX shared.company_members_user_product_idx RENAME TO _cm_f2_20260730_user_product_idx;
ALTER TABLE shared.company_members SET SCHEMA quarantine;
ALTER TABLE quarantine.company_members RENAME TO _shared_company_members_fase2_20260730;
COMMENT ON TABLE quarantine._shared_company_members_fase2_20260730 IS
  'TI-390 Fase 2: shared.company_members arquivada em 2026-07-30 (pertença vive em users_companies; 646 pares exclusivos eram staff/resíduo — análise 2026-07-29). Restore: SET SCHEMA shared + RENAME + constraint _cm_f2_pkey. Política: ~30 dias sem regressão → drop.';

-- ===========================================================================
-- (7) SEM views de compat (decisão 2026-07-30): nenhum resquício do modelo
--     antigo fica no schema — nem product_access (acesso efetivo é sempre a
--     consulta direta users_companies ⋈ company_entitlements; no front,
--     src/lib/effective-access.ts), nem user_entitlements/company_members
--     (nenhum leitor restante; uma view congelada serviria dado DESATUALIZADO
--     a bundles antigos, pior que o 404 que força refresh). As tabelas
--     arquivadas em quarantine ficam intactas para o rollback, invisíveis ao
--     client (schema sem GRANT USAGE para authenticated).
-- ===========================================================================
