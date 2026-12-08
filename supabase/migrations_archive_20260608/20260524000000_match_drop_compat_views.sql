-- ============================================================================
-- Match: drop the public.match_vanguard_* compatibility views.
-- ============================================================================
--
-- DO NOT APPLY UNTIL:
--   1. The new frontend (using @/integrations/supabase/match-client +
--      match.* tables directly) has been deployed via Netlify to production.
--   2. Confirmed no other consumer (edge functions, scripts, external API)
--      is still reading from public.match_vanguard_*.
--   3. Edge function `match-vanguard-notify` has been deleted from prod
--      (the new `match-notify` is what the new frontend calls).
--
-- Created in migration 20260523234225_match_public_compat_views.sql as a
-- transitional shim while the frontend cutover was in flight. Once the
-- cutover is complete these views are dead weight.

BEGIN;

DROP VIEW IF EXISTS public.match_vanguard_product_images;
DROP VIEW IF EXISTS public.match_vanguard_profile_products;
DROP VIEW IF EXISTS public.match_vanguard_profile_tags;
DROP VIEW IF EXISTS public.match_vanguard_industries;
DROP VIEW IF EXISTS public.match_vanguard_tags;
DROP VIEW IF EXISTS public.match_vanguard_interests;
DROP VIEW IF EXISTS public.match_vanguard_profiles;

COMMIT;
