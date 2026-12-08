-- Phase 4: rewrite RLS policies and helper functions that query legacy role
-- tables directly. With Phase 3's shims (has_role, is_internal_staff) the
-- ~120 policies that go through helpers already work against v2, so this
-- phase only touches the small set that bypasses helpers.
--
-- Direct-query policies found by audit:
--   1. maestro.profiles  — "VM admins can manage all profiles"
--   2. maestro.profiles  — "VM admins can view all profiles"
--   3. public.company_team_members  — "CS staff can view all cs assignments"
--   4. public.staff_profiles  — "Clients can view active consultant staff profiles"
--   5. shared.product_access  — "Admins can manage product access"
--
-- Direct-query helper functions:
--   - maestro.is_admin()
--   - maestro.has_access()
--
-- All call sites that go through these helpers automatically benefit from
-- the rewrite (no extra policy edits needed).

-- ===========================================================================
-- 1. Helper rewrites — maestro.is_admin / maestro.has_access → v2-backed
-- ===========================================================================

CREATE OR REPLACE FUNCTION maestro.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
  SELECT shared.has_role_v2(auth.uid(), 'maestro'::public.product_name, 'admin'::shared.app_role_v2);
$$;

CREATE OR REPLACE FUNCTION maestro.has_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = shared, maestro, public, pg_temp
AS $$
  -- Maestro access: any v2 role in the maestro product (admin or client),
  -- OR an active maestro entitlement (covers users granted access without a
  -- role row yet — same semantic as the old "any row in maestro.user_roles").
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = auth.uid() AND product = 'maestro'
  ) OR shared.has_active_entitlement(auth.uid(), 'maestro'::public.product_name);
$$;

-- ===========================================================================
-- 2. Policy rewrites — replace direct legacy-table queries with v2 helpers
-- ===========================================================================

-- 2a. maestro.profiles
DROP POLICY IF EXISTS "VM admins can manage all profiles" ON maestro.profiles;
CREATE POLICY "VM admins can manage all profiles"
  ON maestro.profiles FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

DROP POLICY IF EXISTS "VM admins can view all profiles" ON maestro.profiles;
CREATE POLICY "VM admins can view all profiles"
  ON maestro.profiles FOR SELECT
  USING (maestro.is_admin());

-- 2b. public.company_team_members — CS sees all CS assignments
DROP POLICY IF EXISTS "CS staff can view all cs assignments" ON public.company_team_members;
CREATE POLICY "CS staff can view all cs assignments"
  ON public.company_team_members FOR SELECT
  USING (
    role = 'cs'::text
    AND public.has_role(auth.uid(), 'cs'::public.app_role)
  );

-- 2c. public.staff_profiles — Clients see active consultant staff profiles
DROP POLICY IF EXISTS "Clients can view active consultant staff profiles" ON public.staff_profiles;
CREATE POLICY "Clients can view active consultant staff profiles"
  ON public.staff_profiles FOR SELECT
  USING (
    public.has_role(staff_profiles.id, 'consultant'::public.app_role)
    AND ((SELECT is_active FROM shared.profiles WHERE id = staff_profiles.id) = true)
  );

-- 2d. shared.product_access — Admins manage (director collapses to admin in shim)
DROP POLICY IF EXISTS "Admins can manage product access" ON shared.product_access;
CREATE POLICY "Admins can manage product access"
  ON shared.product_access FOR ALL
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
