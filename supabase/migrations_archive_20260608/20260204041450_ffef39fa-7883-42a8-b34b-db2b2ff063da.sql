-- Add scheduling settings to consultants table
ALTER TABLE public.consultants
ADD COLUMN IF NOT EXISTS session_duration_minutes integer DEFAULT 60,
ADD COLUMN IF NOT EXISTS buffer_before_minutes integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS buffer_after_minutes integer DEFAULT 15,
ADD COLUMN IF NOT EXISTS min_notice_hours integer DEFAULT 24,
ADD COLUMN IF NOT EXISTS max_advance_days integer DEFAULT 60;

-- Create date-specific overrides table (like Calendly's date overrides)
CREATE TABLE IF NOT EXISTS public.consultant_date_overrides (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  consultant_id uuid NOT NULL REFERENCES public.consultants(id) ON DELETE CASCADE,
  override_date date NOT NULL,
  is_available boolean DEFAULT true,
  start_time time without time zone,
  end_time time without time zone,
  reason text,
  created_at timestamp with time zone DEFAULT now(),
  UNIQUE(consultant_id, override_date)
);

-- Enable RLS
ALTER TABLE public.consultant_date_overrides ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Staff can manage date overrides"
ON public.consultant_date_overrides
FOR ALL
USING (is_internal_staff(auth.uid()));

CREATE POLICY "Anyone can view date overrides"
ON public.consultant_date_overrides
FOR SELECT
USING (true);

-- Add comment for documentation
COMMENT ON TABLE public.consultant_date_overrides IS 'Date-specific availability overrides (like Calendly date overrides) - allows marking specific dates as unavailable or with custom hours';