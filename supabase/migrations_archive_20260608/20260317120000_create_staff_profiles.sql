-- Phase 1: Create staff_profiles extension table (additive, no column drops)
-- Shared base (profiles) + 1:1 extension (staff_profiles) for staff-only data

-- Create extension table
CREATE TABLE public.staff_profiles (
  id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  bio TEXT,
  specialties TEXT[],
  google_calendar_id TEXT,
  google_refresh_token TEXT,
  google_calendar_connected BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Apply updated_at trigger
CREATE TRIGGER update_staff_profiles_updated_at
  BEFORE UPDATE ON staff_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Migrate existing staff data
INSERT INTO staff_profiles (id, bio, specialties, google_calendar_id, google_refresh_token, google_calendar_connected)
SELECT p.id, p.bio, p.specialties, p.google_calendar_id, p.google_refresh_token,
       COALESCE(p.google_calendar_connected, false)
FROM profiles p
JOIN user_roles ur ON ur.user_id = p.id
WHERE ur.role IN ('admin', 'director', 'consultant', 'cs');

-- RLS
ALTER TABLE staff_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own staff profile"
  ON staff_profiles FOR SELECT USING (id = auth.uid());

CREATE POLICY "Staff can view all staff profiles"
  ON staff_profiles FOR SELECT USING (is_internal_staff(auth.uid()));

CREATE POLICY "Users can update own staff profile"
  ON staff_profiles FOR UPDATE USING (id = auth.uid());

CREATE POLICY "Admins can manage staff profiles"
  ON staff_profiles FOR ALL USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Clients can view active consultant staff profiles"
  ON staff_profiles FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = staff_profiles.id AND ur.role = 'consultant'
    )
    AND (SELECT is_active FROM profiles WHERE id = staff_profiles.id) = true
  );

-- Auto-create staff_profiles when a staff role is assigned
CREATE OR REPLACE FUNCTION handle_staff_role_assigned()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role IN ('admin','director','manager','consultant','cs','commercial','marketing','financial') THEN
    INSERT INTO staff_profiles (id) VALUES (NEW.user_id) ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_staff_role_assigned
  AFTER INSERT ON user_roles
  FOR EACH ROW EXECUTE FUNCTION handle_staff_role_assigned();
