-- Maestro event attendee enrollment
-- Per-event access codes + per-attendee profile captured at enrollment.

CREATE TABLE maestro.enrollment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  access_code TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  CONSTRAINT enrollment_events_slug_format CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$'),
  CONSTRAINT enrollment_events_code_len CHECK (char_length(access_code) BETWEEN 4 AND 32)
);

ALTER TABLE maestro.enrollment_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read enrollment events"
  ON maestro.enrollment_events FOR SELECT
  USING (maestro.is_admin());

CREATE POLICY "Admins can manage enrollment events"
  ON maestro.enrollment_events FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());


CREATE TABLE maestro.attendee_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  company_name TEXT,
  segment TEXT,
  years_in_business INTEGER,
  number_employees INTEGER,
  current_monthly_revenue NUMERIC,
  projected_annual_revenue NUMERIC,
  average_ticket NUMERIC,
  has_partners BOOLEAN,
  main_pain_points TEXT,
  maestro_expectations TEXT,
  website TEXT,
  instagram_enterprise TEXT,
  instagram_personal TEXT,
  linkedin_url TEXT,
  google_business_url TEXT,
  accepted_terms_at TIMESTAMPTZ NOT NULL,
  enrolled_via_event UUID REFERENCES maestro.enrollment_events(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_maestro_attendee_profiles_email ON maestro.attendee_profiles (lower(email));
CREATE INDEX idx_maestro_attendee_profiles_event ON maestro.attendee_profiles (enrolled_via_event);

ALTER TABLE maestro.attendee_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own attendee profile"
  ON maestro.attendee_profiles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own attendee profile"
  ON maestro.attendee_profiles FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can read all attendee profiles"
  ON maestro.attendee_profiles FOR SELECT
  USING (maestro.is_admin());

-- Keep updated_at fresh
CREATE OR REPLACE FUNCTION maestro.attendee_profiles_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendee_profiles_touch_updated_at
  BEFORE UPDATE ON maestro.attendee_profiles
  FOR EACH ROW EXECUTE FUNCTION maestro.attendee_profiles_touch_updated_at();
