-- Bridge between consultant cronograma (cs_cronograma_events) and client booking
-- availability. The booking page already filters by consultant_blocked_times,
-- which has open SELECT RLS for any authenticated user. cs_cronograma_events is
-- team-scoped and not readable by clients (titles/descriptions are sensitive).
--
-- This SECURITY DEFINER function exposes ONLY the busy windows needed for
-- availability (consultant_id, date, start/end) for team='consultant' events
-- that have explicit times set. All-day events and cs-team events are not
-- returned, so they do not block client bookings.

CREATE OR REPLACE FUNCTION public.get_consultant_internal_busy_times(
  p_consultant_ids uuid[],
  p_date_from date,
  p_date_to date
)
RETURNS TABLE (
  consultant_id uuid,
  block_date date,
  start_time time,
  end_time time
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    owner_id   AS consultant_id,
    event_date AS block_date,
    start_time,
    end_time
  FROM public.cs_cronograma_events
  WHERE team = 'consultant'
    AND owner_id = ANY(p_consultant_ids)
    AND event_date BETWEEN p_date_from AND p_date_to
    AND start_time IS NOT NULL
    AND end_time   IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.get_consultant_internal_busy_times(uuid[], date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_consultant_internal_busy_times(uuid[], date, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_consultant_internal_busy_times(uuid[], date, date) TO authenticated;
