-- =========================================================================
-- CORE — distribute leader entrevistas across the whole CS pool.
--
-- Previously every booking_tokens row was pinned to cycle.cs_user_id and
-- the public booking page only saw that single CS's slots. We now want
-- Vanguard-style pool aggregation: the leader sees any slot where *some*
-- CS is free, and the booking edge fn picks one of the available CS
-- users at confirm time.
--
--   1. booking_tokens.host_user_id becomes NULLable.
--      NULL = pool mode (assign at booking time).
--      A populated value = legacy/explicit single-host mode (still works).
--   2. New SECURITY DEFINER fn core.compute_cs_pool_availability that
--      returns one row per (date, slot, host_uuid) for every user with
--      public.user_roles.role='cs'.
-- =========================================================================

ALTER TABLE core.booking_tokens
  ALTER COLUMN host_user_id DROP NOT NULL;

COMMENT ON COLUMN core.booking_tokens.host_user_id IS
  'When NULL, the booking flow distributes across the whole CS pool (compute_cs_pool_availability). When populated, only that single user is offered.';

CREATE OR REPLACE FUNCTION core.compute_cs_pool_availability(
  from_date date,
  until_date date
)
RETURNS TABLE (
  available_date date,
  start_time time,
  end_time time,
  host_uuid uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = core, public, pg_temp
AS $$
DECLARE
  cs_user RECORD;
BEGIN
  FOR cs_user IN
    SELECT DISTINCT user_id
    FROM public.user_roles
    WHERE role = 'cs'
  LOOP
    RETURN QUERY
      SELECT a.available_date, a.start_time, a.end_time, cs_user.user_id
      FROM core.compute_host_availability(cs_user.user_id, from_date, until_date) a;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION core.compute_cs_pool_availability(date, date)
  TO service_role;

COMMENT ON FUNCTION core.compute_cs_pool_availability(date, date) IS
  'Fans compute_host_availability across every user with public.user_roles.role=''cs''. Returns one row per (date, slot, CS user available) — caller deduplicates for display and picks one host_uuid at booking time.';
