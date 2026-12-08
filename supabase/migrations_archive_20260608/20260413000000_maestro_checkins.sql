-- Check-in tracking for Maestro local-access-only content unlock
-- Users must physically check in at the venue to unlock daily content.
-- Attending day N auto-unlocks all days 1..N.

-- ─── Event configuration (venue location + access code secret) ────
CREATE TABLE maestro.event_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_name TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  radius_meters INT NOT NULL DEFAULT 500,
  active_day SMALLINT NOT NULL DEFAULT 1 CHECK (active_day BETWEEN 1 AND 3),
  code_secret TEXT NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE maestro.event_config ENABLE ROW LEVEL SECURITY;

-- Only admins can read/manage event config
CREATE POLICY "Admins can manage event config"
  ON maestro.event_config FOR ALL
  USING (maestro.is_admin());

-- ─── Check-in records ─────────────────────────────────────────────
CREATE TABLE maestro.checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day_number SMALLINT NOT NULL CHECK (day_number BETWEEN 1 AND 3),
  method TEXT NOT NULL CHECK (method IN ('geolocation', 'access_code', 'admin_override')),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, day_number)
);

CREATE INDEX idx_maestro_checkins_user ON maestro.checkins(user_id);

ALTER TABLE maestro.checkins ENABLE ROW LEVEL SECURITY;

-- Students can view their own check-ins
CREATE POLICY "Students can view own checkins"
  ON maestro.checkins FOR SELECT
  USING (auth.uid() = user_id);

-- Students can create their own check-ins
CREATE POLICY "Students can create own checkins"
  ON maestro.checkins FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Admins can manage all check-ins
CREATE POLICY "Admins can manage all checkins"
  ON maestro.checkins FOR ALL
  USING (maestro.is_admin());

-- ─── Unlocked days function ───────────────────────────────────────
-- Returns an array of day numbers the current user has unlocked.
-- Attending day N unlocks all days 1..N.
CREATE OR REPLACE FUNCTION maestro.unlocked_days()
RETURNS SMALLINT[] AS $$
  SELECT CASE
    WHEN max_day IS NULL THEN '{}'::SMALLINT[]
    ELSE ARRAY(SELECT generate_series(1, max_day)::SMALLINT)
  END
  FROM (
    SELECT MAX(day_number) AS max_day
    FROM maestro.checkins
    WHERE user_id = auth.uid()
  ) sub;
$$ LANGUAGE sql SECURITY DEFINER STABLE;
