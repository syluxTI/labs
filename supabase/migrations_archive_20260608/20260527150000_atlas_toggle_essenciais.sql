-- Adds admin block/unblock support for Day 0 (Essenciais de IA) blocos.
-- Day 0 lives outside the linear unlock-position array, so it can't reuse
-- atlas.toggle_module. We track an inverse array: blocked_essenciais holds
-- bloco IDs that admins have explicitly blocked. Default empty = everything
-- unlocked, matching the existing "Essenciais is always available" behavior
-- and avoiding the need to seed bloco IDs at migration time.

ALTER TABLE atlas.program_state
  ADD COLUMN IF NOT EXISTS blocked_essenciais integer[] NOT NULL DEFAULT '{}'::integer[];

CREATE OR REPLACE FUNCTION atlas.toggle_essenciais(target integer)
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
  SET blocked_essenciais = CASE
        WHEN target = ANY(blocked_essenciais)
          THEN array_remove(blocked_essenciais, target)
        ELSE array_append(blocked_essenciais, target)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING blocked_essenciais INTO result;

  RETURN result;
END;
$function$;

GRANT EXECUTE ON FUNCTION atlas.toggle_essenciais(integer) TO authenticated;
