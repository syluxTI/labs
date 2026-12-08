-- Self-healing RPC for the Maestro "stuck at /produtos" trap.
--
-- Context:
--   maestro.has_access() (the gate used by every RLS policy on maestro.*
--   tables) reads from maestro.user_roles. The frontend MaestroLayout also
--   gates on useMaestroRole() which queries the same table. A user with an
--   entry in shared.product_access(product='maestro') but no row in
--   maestro.user_roles gets bounced out of /maestro and back to /produtos
--   — infinite loop, no way into the product.
--
--   This happens when the maestro-enroll edge function's user_roles upsert
--   silently fails, or when a user was granted product access by another
--   path (admin SQL, migration backfill) without also getting a role row.
--   shared.product_access is the source of truth for entitlement;
--   maestro.user_roles should track it automatically.
--
-- Fix (two layers):
--   1. ensure_user_role(): idempotent RPC the frontend can call to
--      provision the missing row at read time — only if the caller has
--      product_access.maestro. Safe to call repeatedly; no-op on hit.
--   2. Backfill: INSERT the missing rows for every existing orphan so
--      Claudio and anyone in the same state stop being trapped.

CREATE OR REPLACE FUNCTION maestro.ensure_user_role()
RETURNS maestro.app_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = maestro, shared, public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_role maestro.app_role;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Fast path: already has a role.
  SELECT role INTO v_role
  FROM maestro.user_roles
  WHERE user_id = v_user_id
  LIMIT 1;
  IF v_role IS NOT NULL THEN
    RETURN v_role;
  END IF;

  -- Only provision a role if the caller has the Maestro product entitlement.
  -- product_access is the authoritative list; this check prevents random
  -- authenticated users from self-granting Maestro access.
  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'maestro'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  -- Provision the default student role. ON CONFLICT handles a race where
  -- another concurrent call (or the enrollment edge function) inserted
  -- the row between the earlier check and here.
  INSERT INTO maestro.user_roles (user_id, role)
  VALUES (v_user_id, 'student')
  ON CONFLICT (user_id) DO NOTHING
  RETURNING role INTO v_role;

  IF v_role IS NULL THEN
    SELECT role INTO v_role
    FROM maestro.user_roles
    WHERE user_id = v_user_id
    LIMIT 1;
  END IF;

  RETURN v_role;
END;
$$;

REVOKE ALL ON FUNCTION maestro.ensure_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maestro.ensure_user_role() TO authenticated;

COMMENT ON FUNCTION maestro.ensure_user_role() IS
  'Returns the caller''s maestro.user_roles.role, creating a default ''student'' row if the caller has an active shared.product_access entry for product=''maestro'' but no user_roles row yet. Safe to call on every maestro page load — fast path skips writes when a role already exists.';

-- One-time backfill: unblock any user currently trapped in the "has
-- product_access.maestro but missing user_roles row" state.
INSERT INTO maestro.user_roles (user_id, role)
SELECT pa.user_id, 'student'::maestro.app_role
FROM shared.product_access pa
LEFT JOIN maestro.user_roles ur ON ur.user_id = pa.user_id
WHERE pa.product = 'maestro'
  AND pa.revoked_at IS NULL
  AND ur.user_id IS NULL
ON CONFLICT (user_id) DO NOTHING;
