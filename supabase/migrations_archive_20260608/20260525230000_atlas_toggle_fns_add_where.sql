-- Fix: atlas.toggle_module / atlas.toggle_tool updated the singleton
-- program_state row without a WHERE clause, which Supabase's sql_safe_updates
-- blocks with error 21000 ("UPDATE requires a WHERE clause"). Adds an explicit
-- WHERE on the primary key so the safe-updates guard passes.

CREATE OR REPLACE FUNCTION atlas.toggle_module(target integer)
 RETURNS integer[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'atlas', 'public', 'pg_temp'
AS $function$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE atlas.program_state
  SET unlocked_modules = CASE
        WHEN target = ANY(unlocked_modules)
          THEN array_remove(unlocked_modules, target)
        ELSE array_append(unlocked_modules, target)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_modules INTO result;

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION atlas.toggle_tool(target integer)
 RETURNS integer[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'atlas', 'public', 'pg_temp'
AS $function$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE atlas.program_state
  SET unlocked_tools = CASE
        WHEN target = ANY(unlocked_tools)
          THEN array_remove(unlocked_tools, target)
        ELSE array_append(unlocked_tools, target)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_tools INTO result;

  RETURN result;
END;
$function$;
