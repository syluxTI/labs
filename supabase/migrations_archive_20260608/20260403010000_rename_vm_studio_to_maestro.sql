-- Rename schema vm_studio → maestro
ALTER SCHEMA vm_studio RENAME TO maestro;

-- Rename enum value in product_name
ALTER TYPE public.product_name RENAME VALUE 'vm_studio' TO 'maestro';

-- Recreate functions in renamed schema
CREATE OR REPLACE FUNCTION maestro.has_access()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM maestro.user_roles
    WHERE user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION maestro.is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM maestro.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION maestro.get_role()
RETURNS maestro.app_role AS $$
  SELECT role FROM maestro.user_roles
  WHERE user_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER;
