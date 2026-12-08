-- Phase 1c step 1: move public.companies to shared.companies.
--
-- `companies` is referenced by 15 inbound FK constraints. Postgres rewrites those
-- automatically during SET SCHEMA — they continue to point at the same table in
-- its new location. RLS policies, indexes, and the `update_companies_updated_at`
-- trigger all travel with the table.
--
-- A compatibility view in public keeps the ~44 frontend call sites and ~9 edge
-- function call sites working unchanged while we migrate them incrementally.
-- security_invoker=true means the view enforces RLS of the underlying table
-- using the caller's identity.

ALTER TABLE public.companies SET SCHEMA shared;

CREATE VIEW public.companies
  WITH (security_invoker = true)
  AS SELECT * FROM shared.companies;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies
  TO authenticated, anon, service_role;

-- Shared authorization helper used by future RLS cleanup (Phase 1c.2):
-- staff, profile.company_id match, or company_team_members membership.
CREATE OR REPLACE FUNCTION shared.user_has_company_access(_user_id uuid, _company_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, public, pg_temp
AS $$
  SELECT
    public.is_internal_staff(_user_id)
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = _user_id AND company_id = _company_id
    )
    OR EXISTS (
      SELECT 1 FROM public.company_team_members
      WHERE company_id = _company_id AND user_id = _user_id
    );
$$;

GRANT EXECUTE ON FUNCTION shared.user_has_company_access(uuid, uuid)
  TO authenticated, anon, service_role;

COMMENT ON VIEW public.companies IS
  'Compatibility view over shared.companies. Drop once all call sites read from shared.';
COMMENT ON FUNCTION shared.user_has_company_access(uuid, uuid) IS
  'Returns true if the user has access to the company (staff, own profile, or team member).';
