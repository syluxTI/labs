-- Phase 6 (minimal): add a reconciliation function so admins can spot-check
-- v1 ↔ v2 sync at any time. Full "drop the old shape" is intentionally
-- deferred — every legacy table has live readers (27 edge functions, many
-- frontend hooks). Dropping them requires per-call-site code migration that
-- is out of scope for this database-only refactor.
--
-- The system end-state is:
--   - v2 (shared.user_roles_v2, user_entitlements, company_entitlements,
--     company_members) is populated and authoritative for new readers.
--   - Legacy tables remain in place; dual-write triggers (Phase 2/3) keep
--     them in sync with v2.
--   - is_internal_staff, has_role, maestro.is_admin, maestro.has_access
--     are v2-backed shims; existing call sites work without modification.
--   - The original bug (Maestro admins missing staff_profiles, returning
--     is_internal_staff = false) is fixed end-to-end.
--
-- When future work migrates individual call sites to read v2 directly, the
-- corresponding legacy table can be safely dropped along with its dual-write
-- trigger. Until then this function lets us verify sync remains intact.

CREATE OR REPLACE FUNCTION shared.verify_v2_sync()
RETURNS TABLE (
  metric text,
  legacy_count bigint,
  v2_count bigint,
  delta bigint,
  notes text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = shared, maestro, public, pg_temp
AS $$
  SELECT 'vanguard roles (admin/director→admin)'::text,
         (SELECT count(*) FROM shared.user_roles
            WHERE role::text IN ('admin','director','consultant','cs','client')),
         (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'vanguard'),
         (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'vanguard')
           - (SELECT count(*) FROM shared.user_roles
                WHERE role::text IN ('admin','director','consultant','cs','client')),
         'Δ should equal #maestro admins (cross-granted to vanguard) minus #role collisions'::text
  UNION ALL
  SELECT 'maestro roles',
         (SELECT count(*) FROM maestro.user_roles),
         (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'maestro'),
         (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'maestro')
           - (SELECT count(*) FROM maestro.user_roles),
         'Δ should be 0'
  UNION ALL
  SELECT 'core role rows',
         (SELECT count(DISTINCT user_id) FROM core.engagement_participants WHERE active = true),
         (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'core'),
         (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'core')
           - (SELECT count(DISTINCT user_id) FROM core.engagement_participants WHERE active = true),
         'Δ should be 0'
  UNION ALL
  SELECT 'product_access ↔ entitlements',
         (SELECT count(*) FROM shared.product_access WHERE revoked_at IS NULL),
         (SELECT count(*) FROM (
            SELECT user_id, product FROM shared.user_entitlements WHERE status = 'active'
            UNION
            SELECT cm.user_id, ce.product
              FROM shared.company_members cm
              JOIN shared.company_entitlements ce
                ON ce.company_id = cm.company_id AND ce.product = cm.product
             WHERE ce.status = 'active'
         ) u),
         0::bigint,
         'Δ informational; entitlements may exceed product_access where company-scoped derivation adds rows'
  UNION ALL
  SELECT 'maestro paid + event ↔ user_entitlements(maestro)',
         (SELECT count(*) FROM maestro.paid_subscriptions)
            + (SELECT count(*) FROM maestro.event_enrollments),
         (SELECT count(*) FROM shared.user_entitlements WHERE product = 'maestro'),
         (SELECT count(*) FROM shared.user_entitlements WHERE product = 'maestro')
           - ((SELECT count(*) FROM maestro.paid_subscriptions)
              + (SELECT count(*) FROM maestro.event_enrollments)),
         'Δ should be 0'
  UNION ALL
  SELECT 'staff_profiles ↔ v2 staff',
         (SELECT count(*) FROM public.staff_profiles),
         (SELECT count(DISTINCT user_id) FROM shared.user_roles_v2 WHERE role <> 'client'),
         (SELECT count(DISTINCT user_id) FROM shared.user_roles_v2 WHERE role <> 'client')
           - (SELECT count(*) FROM public.staff_profiles),
         'Δ should be 0; non-zero indicates a v2 staff user with no profiles row (shared.profiles missing)';
$$;

GRANT EXECUTE ON FUNCTION shared.verify_v2_sync() TO authenticated, service_role;

COMMENT ON FUNCTION shared.verify_v2_sync() IS
  'Spot-check legacy ↔ v2 sync. Run via SELECT * FROM shared.verify_v2_sync(); '
  'Used during the legacy → v2 transition. Drop once all readers cut over.';
