-- CS Cronograma: personal calendar events for the Customer Success team.
-- Each CS user owns their own events (full CRUD). CS, admin, and director
-- can read all rows so the "team view" toggle works.

CREATE TABLE public.cs_cronograma_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  event_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  location TEXT,
  color TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT cs_cronograma_events_time_order
    CHECK (start_time IS NULL OR end_time IS NULL OR end_time >= start_time),
  CONSTRAINT cs_cronograma_events_color_format
    CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE INDEX idx_cs_cronograma_events_owner_date
  ON public.cs_cronograma_events(owner_id, event_date);
CREATE INDEX idx_cs_cronograma_events_date
  ON public.cs_cronograma_events(event_date);

ALTER TABLE public.cs_cronograma_events ENABLE ROW LEVEL SECURITY;

-- SELECT: CS, admin, director (NOT all internal staff — consultants excluded).
CREATE POLICY "CS and managers can view all cronograma events"
  ON public.cs_cronograma_events
  FOR SELECT
  USING (
    public.has_role(auth.uid(), 'cs')
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'director')
  );

-- INSERT: only as yourself, and only if you are CS, admin, or director.
CREATE POLICY "Owners insert own cronograma events"
  ON public.cs_cronograma_events
  FOR INSERT
  WITH CHECK (
    owner_id = auth.uid()
    AND (
      public.has_role(auth.uid(), 'cs')
      OR public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'director')
    )
  );

-- UPDATE / DELETE: owner only.
CREATE POLICY "Owners update own cronograma events"
  ON public.cs_cronograma_events
  FOR UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners delete own cronograma events"
  ON public.cs_cronograma_events
  FOR DELETE
  USING (owner_id = auth.uid());

CREATE TRIGGER update_cs_cronograma_events_updated_at
  BEFORE UPDATE ON public.cs_cronograma_events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
