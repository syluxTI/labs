-- Update maestro.program_state unlock cap from 15 to 39.
-- Reason: the BRL Turbo curriculum was restructured into 5 content-based
-- manuals (Essenciais de IA=3, Branding=10, Marketing=7, Vendas=9, IA para
-- Empresários=10) totalling 39 unlockable modules.

-- Safety: clamp any existing value into the new range before reapplying the constraint.
UPDATE maestro.program_state
SET unlocked_up_to = LEAST(unlocked_up_to, 39)
WHERE unlocked_up_to > 39;

-- Swap the CHECK constraint (it was created inline with the column — Postgres
-- auto-named it program_state_unlocked_up_to_check; drop any CHECK on the column
-- to be safe, then re-add with the new upper bound).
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
  CHECK (unlocked_up_to >= 0 AND unlocked_up_to <= 39);

-- Recreate unlock_next() with the new cap.
CREATE OR REPLACE FUNCTION maestro.unlock_next()
RETURNS INTEGER
LANGUAGE sql
SECURITY DEFINER
AS $$
  UPDATE maestro.program_state
  SET unlocked_up_to = LEAST(unlocked_up_to + 1, 39),
      updated_at = now(),
      updated_by = auth.uid()
  WHERE unlocked_up_to < 39
  RETURNING unlocked_up_to;
$$;

-- Recreate set_unlocked_up_to() with validation for 0..39.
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

  IF target < 0 OR target > 39 THEN
    RAISE EXCEPTION 'target must be between 0 and 39';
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
