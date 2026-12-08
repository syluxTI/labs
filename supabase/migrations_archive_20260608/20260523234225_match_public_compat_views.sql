-- ============================================================================
-- Match: compatibility views in `public` schema while the frontend cutover is
-- in flight.
-- ============================================================================
--
-- Runs after the schema promotion (20260523234222) + enum (20260523234223) +
-- product registration (20260523234224).
--
-- WHY: the live frontend and the existing match-vanguard-notify edge function
-- still call `supabase.from('match_vanguard_*')` (i.e. the public.* names).
-- Once migration 1 moves the tables to the `match` schema, those names stop
-- existing — every page under /vanguard/brl-match breaks until the frontend
-- refactor is deployed.
--
-- These views are a temporary shim: 1:1 SELECT * from each match.* table,
-- exposed under the legacy public.match_vanguard_* name. Because they're
-- trivial single-table SELECT *, Postgres treats them as auto-updatable, so
-- INSERT/UPDATE/DELETE through the view flow straight to the underlying
-- table (and the triggers on match.* still fire on those writes).
--
-- security_invoker=true (Postgres 15+) makes RLS on the underlying tables
-- run as the calling user, not the view owner. Without it, the views would
-- bypass RLS entirely — a privilege escalation risk.
--
-- CLEANUP: drop these views in a follow-up migration once the new frontend
-- is deployed in production and `public.match_vanguard_*` references are
-- gone from src/ and from supabase/functions/.

BEGIN;

CREATE OR REPLACE VIEW public.match_vanguard_profiles
WITH (security_invoker = true)
AS SELECT * FROM match.profiles;

CREATE OR REPLACE VIEW public.match_vanguard_interests
WITH (security_invoker = true)
AS SELECT * FROM match.interests;

CREATE OR REPLACE VIEW public.match_vanguard_tags
WITH (security_invoker = true)
AS SELECT * FROM match.tags;

CREATE OR REPLACE VIEW public.match_vanguard_profile_tags
WITH (security_invoker = true)
AS SELECT * FROM match.profile_tags;

CREATE OR REPLACE VIEW public.match_vanguard_industries
WITH (security_invoker = true)
AS SELECT * FROM match.industries;

CREATE OR REPLACE VIEW public.match_vanguard_profile_products
WITH (security_invoker = true)
AS SELECT * FROM match.profile_products;

CREATE OR REPLACE VIEW public.match_vanguard_product_images
WITH (security_invoker = true)
AS SELECT * FROM match.product_images;

-- Grants so PostgREST and the frontend keep their existing access surface.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.match_vanguard_profiles,
  public.match_vanguard_interests,
  public.match_vanguard_tags,
  public.match_vanguard_profile_tags,
  public.match_vanguard_industries,
  public.match_vanguard_profile_products,
  public.match_vanguard_product_images
TO authenticated, service_role;

COMMENT ON VIEW public.match_vanguard_profiles IS
  'COMPATIBILITY SHIM — points at match.profiles. Drop after the frontend cutover.';
COMMENT ON VIEW public.match_vanguard_interests IS
  'COMPATIBILITY SHIM — points at match.interests. Drop after the frontend cutover.';
COMMENT ON VIEW public.match_vanguard_tags IS
  'COMPATIBILITY SHIM — points at match.tags. Drop after the frontend cutover.';
COMMENT ON VIEW public.match_vanguard_profile_tags IS
  'COMPATIBILITY SHIM — points at match.profile_tags. Drop after the frontend cutover.';
COMMENT ON VIEW public.match_vanguard_industries IS
  'COMPATIBILITY SHIM — points at match.industries. Drop after the frontend cutover.';
COMMENT ON VIEW public.match_vanguard_profile_products IS
  'COMPATIBILITY SHIM — points at match.profile_products. Drop after the frontend cutover.';
COMMENT ON VIEW public.match_vanguard_product_images IS
  'COMPATIBILITY SHIM — points at match.product_images. Drop after the frontend cutover.';

COMMIT;
