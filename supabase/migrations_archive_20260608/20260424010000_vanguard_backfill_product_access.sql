-- Self-healing for the Vanguard "stuck at /produtos with all products locked" trap.
--
-- Context:
--   SelectProduct gates the Vanguard card on `hasProduct("vanguard")`, which
--   reads from shared.product_access via get_my_products(). But the Vanguard
--   user-creation paths (create-user, invite-user, register-company,
--   create-test-user edge functions) only insert into shared.user_roles —
--   they never insert a matching shared.product_access row. Legacy Vanguard
--   users predate the product_access table entirely and were never
--   backfilled when it was introduced (20260403000000_create_vm_studio_schema).
--
--   Net effect: a Vanguard client who logs in (via /login or /maestro/login)
--   lands on /produtos with Vanguard locked, Maestro locked, Core locked —
--   no way forward. Having a row in shared.user_roles is the de facto
--   invariant for "is a Vanguard user"; shared.product_access must track it.
--
-- Fix (two layers):
--   1. Backfill: insert product_access(product='vanguard') for every user
--      currently in shared.user_roles that doesn't already have one. Unblocks
--      everyone in this state at migration time.
--   2. Trigger on shared.user_roles: after any future insert, auto-create
--      the matching product_access row so the two tables stay in sync
--      without relying on each edge function to remember.

-- 1. One-time backfill.
INSERT INTO shared.product_access (user_id, product)
SELECT DISTINCT ur.user_id, 'vanguard'::public.product_name
FROM shared.user_roles ur
LEFT JOIN shared.product_access pa
  ON pa.user_id = ur.user_id
  AND pa.product = 'vanguard'
WHERE pa.user_id IS NULL
ON CONFLICT (user_id, product) DO NOTHING;

-- 2. Trigger to keep product_access in sync with user_roles going forward.
CREATE OR REPLACE FUNCTION shared.sync_vanguard_product_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  INSERT INTO shared.product_access (user_id, product)
  VALUES (NEW.user_id, 'vanguard'::public.product_name)
  ON CONFLICT (user_id, product) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_vanguard_product_access ON shared.user_roles;
CREATE TRIGGER trg_sync_vanguard_product_access
AFTER INSERT ON shared.user_roles
FOR EACH ROW
EXECUTE FUNCTION shared.sync_vanguard_product_access();

COMMENT ON FUNCTION shared.sync_vanguard_product_access() IS
  'Auto-provisions shared.product_access(product=''vanguard'') when a row is inserted into shared.user_roles. Keeps product entitlement in sync with Vanguard role assignment without relying on each edge function to remember.';
