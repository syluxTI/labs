-- Raise the unlock cap from 39 → 43.
-- New module counts: essenciais-ia=3, branding=10, marketing=7, vendas=12, ia-pratica=11 → 43 total.

-- Clamp any existing value into the new range before altering the constraint.
UPDATE maestro.program_state
SET unlocked_up_to = LEAST(unlocked_up_to, 43)
WHERE unlocked_up_to > 43;

-- Drop the old CHECK constraint and add the new one.
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'maestro.program_state'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%unlocked_up_to%'
  LOOP
    EXECUTE format('ALTER TABLE maestro.program_state DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE maestro.program_state
  ADD CONSTRAINT program_state_unlocked_up_to_check
  CHECK (unlocked_up_to >= 0 AND unlocked_up_to <= 43);

-- Recreate unlock_next() capped at 43.
CREATE OR REPLACE FUNCTION maestro.unlock_next()
RETURNS INTEGER
LANGUAGE sql
SECURITY DEFINER
AS $$
  UPDATE maestro.program_state
  SET unlocked_up_to = LEAST(unlocked_up_to + 1, 43),
      updated_at = now(),
      updated_by = auth.uid()
  WHERE unlocked_up_to < 43
  RETURNING unlocked_up_to;
$$;

-- Recreate set_unlocked_up_to() accepting 0..43.
CREATE OR REPLACE FUNCTION maestro.set_unlocked_up_to(target INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result INTEGER;
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state';
  END IF;

  IF target < 0 OR target > 43 THEN
    RAISE EXCEPTION 'target must be between 0 and 43';
  END IF;

  UPDATE maestro.program_state
  SET unlocked_up_to = target,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_up_to INTO result;

  RETURN result;
END;
$$;
