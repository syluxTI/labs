-- Consultant blocked times: consultants and admins can block specific time slots
-- so clients cannot book sessions during those windows. The booking flow filters
-- out any FIXED_SLOT that overlaps a block for the targeted consultant.

CREATE TABLE public.consultant_blocked_times (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  block_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  reason TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT consultant_blocked_times_time_order CHECK (end_time > start_time)
);

CREATE INDEX idx_consultant_blocked_times_consultant_date
  ON public.consultant_blocked_times(consultant_id, block_date);
CREATE INDEX idx_consultant_blocked_times_date
  ON public.consultant_blocked_times(block_date);

ALTER TABLE public.consultant_blocked_times ENABLE ROW LEVEL SECURITY;

-- SELECT: any authenticated user can read so the booking page can compute
-- availability with RLS in effect. Blocks contain no sensitive data.
CREATE POLICY "Authenticated users can view consultant blocks"
  ON public.consultant_blocked_times
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- INSERT: a consultant can block their own time; admins/directors can block any
-- consultant's time on their behalf.
CREATE POLICY "Consultants and admins can create blocks"
  ON public.consultant_blocked_times
  FOR INSERT
  WITH CHECK (
    (consultant_id = auth.uid() AND public.has_role(auth.uid(), 'consultant'))
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'director')
  );

CREATE POLICY "Consultants and admins can update blocks"
  ON public.consultant_blocked_times
  FOR UPDATE
  USING (
    (consultant_id = auth.uid() AND public.has_role(auth.uid(), 'consultant'))
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'director')
  )
  WITH CHECK (
    (consultant_id = auth.uid() AND public.has_role(auth.uid(), 'consultant'))
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'director')
  );

CREATE POLICY "Consultants and admins can delete blocks"
  ON public.consultant_blocked_times
  FOR DELETE
  USING (
    (consultant_id = auth.uid() AND public.has_role(auth.uid(), 'consultant'))
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'director')
  );

CREATE TRIGGER update_consultant_blocked_times_updated_at
  BEFORE UPDATE ON public.consultant_blocked_times
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
