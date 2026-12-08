-- Backfill missing migrations for objects added out-of-band in production.
--
-- The migration history references several schema bits that were created
-- directly against prod (via Studio or psql) and never captured as files.
-- `supabase:reset` against a fresh local DB therefore fails when later
-- migrations try to use those objects. Each fix here is idempotent
-- (`IF NOT EXISTS`) and a no-op in prod.

-- 1. consulting_sessions.planning_progress (JSONB) — used by:
--    20260310190000_allow_client_update_planning_progress.sql
--    20260506140000_health_score_planning_source.sql
--    20260506160000_health_score_fix_on_conflict.sql
ALTER TABLE public.consulting_sessions
  ADD COLUMN IF NOT EXISTS planning_progress JSONB;

-- 2. journey_status enum — extra values added in prod, referenced by:
--    20260506160646_per_product_approval.sql
--    20260506181500_grant_revoke_with_maestro_plan.sql
--    20260506190000_fix_maestro_grant_traps.sql
--    20260506200000_grant_seed_and_event_to_paid.sql
ALTER TYPE public.journey_status ADD VALUE IF NOT EXISTS 'client_pending_approval';
ALTER TYPE public.journey_status ADD VALUE IF NOT EXISTS 'client_reproved_cs';
ALTER TYPE public.journey_status ADD VALUE IF NOT EXISTS 'devolutiva_pending_approval';
ALTER TYPE public.journey_status ADD VALUE IF NOT EXISTS 'devolutiva_completed';
