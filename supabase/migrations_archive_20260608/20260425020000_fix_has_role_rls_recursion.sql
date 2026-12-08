-- Fix RLS infinite recursion on user_roles tables.
--
-- Root cause: `LANGUAGE sql` STABLE SECURITY DEFINER functions are eligible
-- for planner inlining. Once inlined into a policy expression, the SECURITY
-- DEFINER attribute is lost — the inlined body runs as the caller. When the
-- function reads from the same RLS-protected table, the policy fires
-- recursively and PostgreSQL aborts with 42P17.
--
-- Fix: make every gatekeeper non-inlinable (plpgsql) so SECURITY DEFINER
-- actually takes effect, then drop+recreate every policy that depended on
-- the old function bodies so cached plans get rebuilt against the new ones.
--
-- Also extends `public.app_role` with the staff sub-roles the
-- `handle_staff_role_assigned` trigger references — prod has these, fresh
-- local stacks don't, and `ADD VALUE IF NOT EXISTS` makes both sides safe.

-- ── 1. app_role enum (idempotent) ──
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'commercial';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'marketing';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'financial';

-- ── 2. public.has_role() — used by shared.user_roles policies ──
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles
    WHERE user_id = _user_id AND role = _role
  ) INTO v_exists;
  RETURN v_exists;
END
$$;

DROP POLICY IF EXISTS "Admins can manage roles" ON shared.user_roles;
CREATE POLICY "Admins can manage roles" ON shared.user_roles
  FOR ALL
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- ── 3. maestro.is_admin() / maestro.has_access() ──
CREATE OR REPLACE FUNCTION maestro.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'maestro', 'public', 'pg_temp'
AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM maestro.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'::maestro.app_role
  ) INTO v_exists;
  RETURN v_exists;
END
$$;

CREATE OR REPLACE FUNCTION maestro.has_access()
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'maestro', 'public', 'pg_temp'
AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM maestro.user_roles
    WHERE user_id = auth.uid()
  ) INTO v_exists;
  RETURN v_exists;
END
$$;

-- The maestro.user_roles "VM admins can manage roles" policy was a raw
-- inline EXISTS against the same table — guaranteed self-recursion. Replace
-- with a function call so the SECURITY DEFINER context applies.
DROP POLICY IF EXISTS "VM admins can manage roles" ON maestro.user_roles;
CREATE POLICY "VM admins can manage roles" ON maestro.user_roles
  FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());
