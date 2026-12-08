-- Library of saved venues for the Maestro admin venue config page.
-- Admins can save multiple venues and quickly select one to become the
-- active event venue (which still lives in maestro.event_config).

CREATE TABLE maestro.saved_venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  radius_meters INT NOT NULL DEFAULT 500,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE maestro.saved_venues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage saved venues"
  ON maestro.saved_venues FOR ALL
  USING (maestro.is_admin());
