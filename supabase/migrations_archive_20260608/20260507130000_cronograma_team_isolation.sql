-- Cronograma: isolate events by team so consultants and CS see only their own.
-- Each row is now tagged with team ('cs' | 'consultant'). SELECT/INSERT
-- policies enforce that members of one team cannot see or write the other's
-- events. Owner is still the only one who can UPDATE/DELETE their own rows.

ALTER TABLE public.cs_cronograma_events
  ADD COLUMN team TEXT NOT NULL DEFAULT 'cs';

ALTER TABLE public.cs_cronograma_events
  ALTER COLUMN team DROP DEFAULT;

ALTER TABLE public.cs_cronograma_events
  ADD CONSTRAINT cs_cronograma_events_team_check
  CHECK (team IN ('cs', 'consultant'));

CREATE INDEX idx_cs_cronograma_events_team_date
  ON public.cs_cronograma_events(team, event_date);

-- Replace SELECT and INSERT policies with team-aware versions.
DROP POLICY IF EXISTS "CS and managers can view all cronograma events"
  ON public.cs_cronograma_events;
DROP POLICY IF EXISTS "Owners insert own cronograma events"
  ON public.cs_cronograma_events;

CREATE POLICY "Members view their team's cronograma"
  ON public.cs_cronograma_events
  FOR SELECT
  USING (
    (team = 'cs' AND public.has_role(auth.uid(), 'cs'))
    OR (team = 'consultant' AND public.has_role(auth.uid(), 'consultant'))
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'director')
  );

CREATE POLICY "Owners insert events for their own team"
  ON public.cs_cronograma_events
  FOR INSERT
  WITH CHECK (
    owner_id = auth.uid()
    AND (
      (team = 'cs' AND public.has_role(auth.uid(), 'cs'))
      OR (team = 'consultant' AND public.has_role(auth.uid(), 'consultant'))
    )
  );

-- UPDATE and DELETE policies (owner-only) remain unchanged from the previous
-- migration; no changes here.
