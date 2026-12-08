-- Allow a cronograma event to have additional consultant participants. The
-- event creator stays in owner_id; extra invitees go into this junction table.
-- The booking availability RPC is rewritten so each participant (owner OR
-- attendee) has their client agenda blocked at the event time.

CREATE TABLE public.cs_cronograma_event_attendees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.cs_cronograma_events(id) ON DELETE CASCADE,
  consultant_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  added_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, consultant_id)
);

CREATE INDEX idx_cs_cronograma_attendees_event ON public.cs_cronograma_event_attendees(event_id);
CREATE INDEX idx_cs_cronograma_attendees_consultant ON public.cs_cronograma_event_attendees(consultant_id);

ALTER TABLE public.cs_cronograma_event_attendees ENABLE ROW LEVEL SECURITY;

-- SELECT: anyone who can see the parent event can see its attendees.
-- Mirrors the team-scoped RLS on cs_cronograma_events.
CREATE POLICY "Read attendees when event is visible"
  ON public.cs_cronograma_event_attendees
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.cs_cronograma_events e
      WHERE e.id = event_id
        AND (
          public.has_role(auth.uid(), 'admin')
          OR public.has_role(auth.uid(), 'director')
          OR (e.team = 'consultant' AND public.has_role(auth.uid(), 'consultant'))
          OR (e.team = 'cs' AND public.has_role(auth.uid(), 'cs'))
        )
    )
  );

-- INSERT: only the event owner can add attendees.
CREATE POLICY "Event owner inserts attendees"
  ON public.cs_cronograma_event_attendees
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.cs_cronograma_events e
      WHERE e.id = event_id AND e.owner_id = auth.uid()
    )
  );

-- DELETE: event owner removes any attendee; each attendee can remove themselves.
CREATE POLICY "Owner or self can delete attendee"
  ON public.cs_cronograma_event_attendees
  FOR DELETE
  USING (
    consultant_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.cs_cronograma_events e
      WHERE e.id = event_id AND e.owner_id = auth.uid()
    )
  );

-- Replace the busy-times RPC so it returns one row per consultant involved
-- (owner OR attendee). Same signature as before — booking flow stays unchanged.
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
  WITH src AS (
    SELECT owner_id AS consultant_id, event_date, start_time, end_time
    FROM public.cs_cronograma_events
    WHERE team = 'consultant'
      AND event_date BETWEEN p_date_from AND p_date_to
      AND start_time IS NOT NULL
      AND end_time   IS NOT NULL
    UNION ALL
    SELECT a.consultant_id, e.event_date, e.start_time, e.end_time
    FROM public.cs_cronograma_event_attendees a
    JOIN public.cs_cronograma_events e ON e.id = a.event_id
    WHERE e.team = 'consultant'
      AND e.event_date BETWEEN p_date_from AND p_date_to
      AND e.start_time IS NOT NULL
      AND e.end_time   IS NOT NULL
  )
  SELECT consultant_id, event_date AS block_date, start_time, end_time
  FROM src
  WHERE consultant_id = ANY(p_consultant_ids);
$$;

REVOKE ALL ON FUNCTION public.get_consultant_internal_busy_times(uuid[], date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_consultant_internal_busy_times(uuid[], date, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_consultant_internal_busy_times(uuid[], date, date) TO authenticated;
