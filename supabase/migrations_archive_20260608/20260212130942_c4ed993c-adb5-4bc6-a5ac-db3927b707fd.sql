
-- Step 1: Ensure one role per user (keep highest priority)
DELETE FROM public.user_roles
WHERE id NOT IN (
  SELECT DISTINCT ON (user_id) id
  FROM public.user_roles
  ORDER BY user_id,
    CASE role
      WHEN 'admin' THEN 1
      WHEN 'director' THEN 2
      WHEN 'consultant' THEN 3
      WHEN 'cs' THEN 4
      WHEN 'client' THEN 5
      ELSE 6
    END,
    created_at ASC
);

-- Step 2: Add unique constraint on user_id
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_unique UNIQUE (user_id);

-- Step 3: Remove unused enum values by converting to text and back
-- First drop dependent objects
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
DROP FUNCTION IF EXISTS public.has_role(uuid, app_role);

-- Convert columns to text
ALTER TABLE public.user_roles ALTER COLUMN role TYPE text USING role::text;
ALTER TABLE public.company_assignments ALTER COLUMN role TYPE text USING role::text;

-- Drop and recreate enum
DROP TYPE public.app_role;
CREATE TYPE public.app_role AS ENUM ('admin', 'director', 'consultant', 'cs', 'client');

-- Convert back
ALTER TABLE public.user_roles ALTER COLUMN role TYPE public.app_role USING role::public.app_role;
ALTER TABLE public.company_assignments ALTER COLUMN role TYPE public.app_role USING role::public.app_role;

-- Step 4: Recreate has_role function
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Step 5: Recreate RLS policy
CREATE POLICY "Admins can manage roles"
  ON public.user_roles
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Step 6: Update is_internal_staff
CREATE OR REPLACE FUNCTION public.is_internal_staff(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'director', 'consultant', 'cs')
  )
$$;
