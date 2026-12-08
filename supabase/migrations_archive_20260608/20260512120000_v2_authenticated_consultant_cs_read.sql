-- Step 1b prep: add v2-side read policies for cross-user role lookups.
--
-- Legacy shared.user_roles already exposes consultant + cs rows to every
-- authenticated user via these two policies:
--
--   "Authenticated users can view consultant roles" (USING role = 'consultant')
--   "Authenticated users can view cs roles"         (USING role = 'cs')
--
-- The frontend depends on those for client-facing consultant pickers
-- (useConsulting / useAggregatedAvailability), CS assignment dialogs, and
-- chat-recipient pickers — none of which run as staff. shared.user_roles_v2
-- so far only has "read own" + "staff manage", so flipping those reads to v2
-- would silently return empty for clients.
--
-- This migration mirrors both legacy policies onto user_roles_v2. Scope is
-- intentionally not narrowed to product='vanguard': v2's consultant + cs
-- roles only exist for the vanguard product anyway (the Phase 2 backfill
-- never creates consultant/cs rows for maestro), so the policies stay
-- behavior-identical to the legacy table.

DROP POLICY IF EXISTS "user_roles_v2: authenticated read consultant rows"
  ON shared.user_roles_v2;
CREATE POLICY "user_roles_v2: authenticated read consultant rows"
  ON shared.user_roles_v2 FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND role = 'consultant'::shared.app_role_v2
  );

DROP POLICY IF EXISTS "user_roles_v2: authenticated read cs rows"
  ON shared.user_roles_v2;
CREATE POLICY "user_roles_v2: authenticated read cs rows"
  ON shared.user_roles_v2 FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND role = 'cs'::shared.app_role_v2
  );
