-- Consultant holiday overrides: lets a consultant declare they work on a given
-- holiday so the booking aggregator can offer their slots to clients on that
-- date. Without an override the holiday remains blocked for everyone (default
-- behavior in src/lib/holidays.ts + src/hooks/useAggregatedAvailability.tsx).

CREATE TABLE public.consultant_holiday_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  override_date DATE NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT consultant_holiday_overrides_unique UNIQUE (consultant_id, override_date)
);

CREATE INDEX idx_consultant_holiday_overrides_date
  ON public.consultant_holiday_overrides(override_date);
CREATE INDEX idx_consultant_holiday_overrides_consultant_date
  ON public.consultant_holiday_overrides(consultant_id, override_date);

ALTER TABLE public.consultant_holiday_overrides ENABLE ROW LEVEL SECURITY;

-- SELECT: any authenticated user can read so the booking aggregator can decide
-- whether to offer slots on a holiday.
CREATE POLICY "Authenticated users can view holiday overrides"
  ON public.consultant_holiday_overrides
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- INSERT: only the consultant themselves can declare they work on a holiday.
CREATE POLICY "Consultants insert their own holiday overrides"
  ON public.consultant_holiday_overrides
  FOR INSERT
  WITH CHECK (
    consultant_id = auth.uid()
    AND public.has_role(auth.uid(), 'consultant')
  );

-- DELETE: consultant deletes their own; admins/directors can also delete.
CREATE POLICY "Consultants and admins can delete holiday overrides"
  ON public.consultant_holiday_overrides
  FOR DELETE
  USING (
    consultant_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'director')
  );
