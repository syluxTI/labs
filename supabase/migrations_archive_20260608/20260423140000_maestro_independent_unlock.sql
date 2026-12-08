-- Replace the sequential unlocked_up_to model with an independent per-module
-- array. Each integer in unlocked_modules is a linear position (1-based) that
-- is currently unlocked. Admins can add or remove any position freely.

-- 1. Add the new column.
ALTER TABLE maestro.program_state
  ADD COLUMN IF NOT EXISTS unlocked_modules INTEGER[] NOT NULL DEFAULT '{}';

-- 2. Migrate existing data: positions 1..unlocked_up_to become array entries.
UPDATE maestro.program_state
SET unlocked_modules = (
  SELECT COALESCE(array_agg(s ORDER BY s), '{}')
  FROM generate_series(1, GREATEST(unlocked_up_to, 0)) s
)
WHERE unlocked_up_to > 0;

-- 3. Drop old CHECK constraint(s) on unlocked_up_to.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'maestro.program_state'::regclass
      AND pg_get_constraintdef(oid) ILIKE '%unlocked_up_to%'
  LOOP
    EXECUTE format('ALTER TABLE maestro.program_state DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

-- 4. Drop the old column.
ALTER TABLE maestro.program_state DROP COLUMN IF EXISTS unlocked_up_to;

-- 5. Drop obsolete RPCs.
DROP FUNCTION IF EXISTS maestro.unlock_next();
DROP FUNCTION IF EXISTS maestro.set_unlocked_up_to(INTEGER);

-- 6. New RPC: toggle a single module position on/off.
CREATE OR REPLACE FUNCTION maestro.toggle_module(target INTEGER)
RETURNS INTEGER[]
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE maestro.program_state
  SET
    unlocked_modules = CASE
      WHEN target = ANY(unlocked_modules)
        THEN array_remove(unlocked_modules, target)
      ELSE
        array_append(unlocked_modules, target)
    END,
    updated_at  = now(),
    updated_by  = auth.uid()
  RETURNING unlocked_modules INTO result;

  RETURN result;
END;
$$;
