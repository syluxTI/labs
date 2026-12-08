-- ==============================================
-- VM STUDIO SCHEMA — Separate product under BRL Labs
-- ==============================================

-- Create the vm_studio schema
CREATE SCHEMA IF NOT EXISTS vm_studio;

-- ------------------------------------------
-- Product Access (shared, lives in public)
-- Maps users to the products they can access
-- ------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.product_name AS ENUM ('vanguard', 'vm_studio');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.product_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product public.product_name NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  UNIQUE(user_id, product)
);

ALTER TABLE public.product_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own product access"
  ON public.product_access FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage product access"
  ON public.product_access FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid()
      AND role IN ('admin', 'director')
    )
  );

-- ------------------------------------------
-- VM Studio Role Enum (independent from Vanguard's app_role)
-- ------------------------------------------
CREATE TYPE vm_studio.app_role AS ENUM ('student', 'admin');

-- ------------------------------------------
-- VM Studio User Roles
-- ------------------------------------------
CREATE TABLE vm_studio.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role vm_studio.app_role NOT NULL DEFAULT 'student',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

ALTER TABLE vm_studio.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own role"
  ON vm_studio.user_roles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "VM admins can manage roles"
  ON vm_studio.user_roles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM vm_studio.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
    )
  );

-- ------------------------------------------
-- VM Studio Profiles
-- ------------------------------------------
CREATE TABLE vm_studio.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

ALTER TABLE vm_studio.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON vm_studio.profiles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
  ON vm_studio.profiles FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "VM admins can view all profiles"
  ON vm_studio.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM vm_studio.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
    )
  );

CREATE POLICY "VM admins can manage all profiles"
  ON vm_studio.profiles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM vm_studio.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
    )
  );

-- ------------------------------------------
-- Helper Functions
-- ------------------------------------------
CREATE OR REPLACE FUNCTION vm_studio.has_access()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM vm_studio.user_roles
    WHERE user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION vm_studio.is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM vm_studio.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION vm_studio.get_role()
RETURNS vm_studio.app_role AS $$
  SELECT role FROM vm_studio.user_roles
  WHERE user_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER;

-- ------------------------------------------
-- Grant Supabase access to the new schema
-- ------------------------------------------
GRANT USAGE ON SCHEMA vm_studio TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA vm_studio TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA vm_studio TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA vm_studio
  GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA vm_studio
  GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
