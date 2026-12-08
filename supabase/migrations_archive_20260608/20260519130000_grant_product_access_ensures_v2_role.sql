-- ============================================================================
-- Migration: grant_product_access ensures user_roles_v2 client row for vanguard/core
-- ============================================================================
--
-- Problem
-- -------
-- When an admin clicks "Liberar Vanguard" in /admin/cadastros, the RPC
-- `grant_product_access` writes shared.product_access and updates
-- public.companies. The Phase-3 dual-write trigger then mirrors product_access
-- into shared.user_entitlements. None of those writes touch shared.user_roles_v2.
--
-- Downstream readers — /admin/usuarios filter, useUserRole, AuthContext role
-- resolution — depend on user_roles_v2. Users who only get a product grant end
-- up "liberated" (product visible) but role-less (invisible to user mgmt UI,
-- null role on login). At time of writing, 15 users are in that state.
--
-- Fix
-- ---
-- Make grant_product_access idempotently insert the matching v2 client role
-- whenever it grants Vanguard. Maestro has its own role table
-- (maestro.user_roles — handled separately in the same function). Core is
-- pre-launch; add it back here when the product ships.
-- Backfill the existing victims so they appear in /admin/usuarios immediately.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.grant_product_access(
  p_user_id   uuid,
  p_product   public.product_name,
  p_plan_code text DEFAULT NULL
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'maestro', 'pg_temp'
AS $function$
DECLARE
  v_caller_role         public.app_role;
  v_plan_id             uuid;
  v_prior_event_id      uuid;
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

    SELECT event_id INTO v_prior_event_id
      FROM maestro.event_enrollments
     WHERE user_id = p_user_id
     LIMIT 1;

    IF v_prior_event_id IS NOT NULL THEN
      DELETE FROM maestro.event_enrollments WHERE user_id = p_user_id;
    END IF;

    INSERT INTO maestro.paid_subscriptions (user_id, granted_by, notes)
    VALUES (
      p_user_id,
      auth.uid(),
      CASE
        WHEN v_prior_event_id IS NOT NULL
          THEN 'Upgraded from event_enrollments.event_id=' || v_prior_event_id::text
        ELSE NULL
      END
    )
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');

    INSERT INTO maestro.subscriptions (user_id, plan_id, status, granted_by)
    VALUES (p_user_id, v_plan_id, 'active', auth.uid());

    INSERT INTO maestro.user_roles (user_id, role)
    VALUES (p_user_id, 'student')
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO maestro.business_profiles (
      user_id, email, full_name, phone, company_name
    )
    SELECT
      p.id,
      p.email,
      COALESCE(p.full_name, p.email),
      p.phone,
      c.name
    FROM public.profiles p
    LEFT JOIN public.companies c ON c.id = p.company_id
    WHERE p.id = p_user_id
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO maestro.businesses (user_id, name, is_primary)
    SELECT
      p_user_id,
      COALESCE(
        NULLIF(bp.company_name, ''),
        NULLIF(c.name, ''),
        'Meu negocio'
      ),
      true
    FROM (SELECT 1) AS unit
    LEFT JOIN maestro.business_profiles bp ON bp.user_id  = p_user_id
    LEFT JOIN public.profiles p             ON p.id        = p_user_id
    LEFT JOIN public.companies c            ON c.id        = p.company_id
    WHERE NOT EXISTS (
      SELECT 1 FROM maestro.businesses WHERE user_id = p_user_id
    );
  END IF;

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

  -- NEW: ensure the v2 client role exists for Vanguard grants.
  -- Maestro uses maestro.user_roles (handled above), not user_roles_v2.
  -- Core is pre-launch — when it ships, expand this branch to include 'core'.
  IF p_product = 'vanguard' THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    VALUES (p_user_id, 'vanguard', 'client')
    ON CONFLICT (user_id, product, role) DO NOTHING;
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
END;
$function$;

-- Backfill: any user with active Vanguard product_access but NO role at all
-- for Vanguard (any role) gets a 'client' row. Critical: check for ANY role,
-- not just role='client' — otherwise staff users (admin/consultant/cs) who
-- have Vanguard access would get a duplicate 'client' row and break
-- useUserRole.maybeSingle(). Core is pre-launch and intentionally skipped.
INSERT INTO shared.user_roles_v2 (user_id, product, role)
SELECT pa.user_id, pa.product, 'client'::shared.app_role_v2
  FROM shared.product_access pa
 WHERE pa.revoked_at IS NULL
   AND pa.product = 'vanguard'
   AND NOT EXISTS (
     SELECT 1
       FROM shared.user_roles_v2 ur
      WHERE ur.user_id = pa.user_id
        AND ur.product = pa.product
   )
ON CONFLICT (user_id, product, role) DO NOTHING;
