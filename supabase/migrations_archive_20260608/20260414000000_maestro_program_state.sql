-- Global program unlock state (singleton row)
-- Tracks how far the presenter has unlocked: 0 = nothing, 1-15 = linear module position
-- Day1/M1=1, Day1/M2=2, ..., Day1/M5=5, Day2/M1=6, ..., Day3/M5=15
CREATE TABLE maestro.program_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unlocked_up_to INTEGER NOT NULL DEFAULT 0 CHECK (unlocked_up_to >= 0 AND unlocked_up_to <= 15),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id)
);

-- Seed with initial row (nothing unlocked)
INSERT INTO maestro.program_state (unlocked_up_to) VALUES (0);

-- Required for Supabase Realtime to send full row on UPDATE
ALTER TABLE maestro.program_state REPLICA IDENTITY FULL;

-- Add to realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE maestro.program_state;

-- RLS
ALTER TABLE maestro.program_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Maestro users can read program state"
  ON maestro.program_state FOR SELECT
  USING (maestro.has_access());

CREATE POLICY "Admins can update program state"
  ON maestro.program_state FOR UPDATE
  USING (maestro.is_admin());

-- Atomic unlock function (avoids race conditions)
-- WHERE clause is required by pg_safeupdate and naturally caps at 15
CREATE OR REPLACE FUNCTION maestro.unlock_next()
RETURNS INTEGER
LANGUAGE sql
SECURITY DEFINER
AS $$
  UPDATE maestro.program_state
  SET unlocked_up_to = LEAST(unlocked_up_to + 1, 15),
      updated_at = now(),
      updated_by = auth.uid()
  WHERE unlocked_up_to < 15
  RETURNING unlocked_up_to;
$$;
