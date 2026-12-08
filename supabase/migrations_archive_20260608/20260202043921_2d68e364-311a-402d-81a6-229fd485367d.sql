-- Bootstraps the original admin role for the founder user. Made conditional
-- on the user existing so a fresh local Supabase stack (which has no
-- production users yet) can still apply the migration without an FK error.
-- On production the user exists, so this still inserts as before; subsequent
-- runs are no-ops thanks to ON CONFLICT.
INSERT INTO user_roles (user_id, role)
SELECT '2b86445c-f4b9-44b0-befa-7d3c4d936e4d', 'admin'
WHERE EXISTS (
  SELECT 1 FROM auth.users WHERE id = '2b86445c-f4b9-44b0-befa-7d3c4d936e4d'
)
ON CONFLICT (user_id, role) DO NOTHING;