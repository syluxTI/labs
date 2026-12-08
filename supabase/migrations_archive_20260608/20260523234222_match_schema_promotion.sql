-- ============================================================================
-- Match: promote from Vanguard sub-feature (public.match_vanguard_*) to a
-- standalone product with its own `match` schema, mirroring core/maestro.
-- ============================================================================
--
-- This migration only moves and renames structures. No data is added or
-- removed. The product is registered in shared.product_plans + product_access
-- in a follow-up migration so the cutover stays composable.
--
-- Move/rename pairs (public → match, suffix `_vanguard` dropped):
--   public.match_vanguard_profiles         → match.profiles
--   public.match_vanguard_interests        → match.interests
--   public.match_vanguard_tags             → match.tags
--   public.match_vanguard_profile_tags     → match.profile_tags
--   public.match_vanguard_industries       → match.industries
--   public.match_vanguard_profile_products → match.profile_products
--   public.match_vanguard_product_images   → match.product_images
--
-- Trigger functions that referenced public.match_vanguard_* by name are also
-- moved into the `match` schema and rewritten to use the new names.
--
-- Helpers that touch only generic infra (update_updated_at_column, is_internal_staff,
-- can_manage_match_tags which reads public.user_roles only) stay in `public`.
--
-- Storage bucket `match-vanguard` is intentionally NOT renamed: the bucket name
-- is referenced from existing storage.objects RLS policies and from URLs already
-- written into match.profile_products / match.product_images rows. Treat the
-- bucket name as an opaque identifier; the brand-facing surface stays "Match".

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Schema + grants
-- ---------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS match;
GRANT USAGE ON SCHEMA match TO authenticated, anon, service_role;

COMMENT ON SCHEMA match IS
  'Match product schema. Peer-to-peer networking between member companies. Tables FK to shared.companies / auth.users only — no public.* deps.';

-- ---------------------------------------------------------------------------
-- 2. Drop existing triggers + functions that reference the old table names.
--    Tables are moved next; recreating the helpers afterwards points them at
--    the new match.* names.
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS detect_mutual_match_after_insert
  ON public.match_vanguard_interests;
DROP TRIGGER IF EXISTS revert_mutual_on_cancel_trg
  ON public.match_vanguard_interests;
DROP TRIGGER IF EXISTS trg_enforce_match_tags_limit
  ON public.match_vanguard_profile_tags;

DROP FUNCTION IF EXISTS public.detect_mutual_match();
DROP FUNCTION IF EXISTS public.revert_mutual_on_cancel();
DROP FUNCTION IF EXISTS public.enforce_match_tags_limit();

-- ---------------------------------------------------------------------------
-- 3. Drop existing RLS policies (their qual/with_check reference old names).
--    Recreated against the new names in section 6.
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Anyone authenticated can view published profiles"
  ON public.match_vanguard_profiles;
DROP POLICY IF EXISTS "Client can insert own match profile"
  ON public.match_vanguard_profiles;
DROP POLICY IF EXISTS "Client can update own match profile, staff any"
  ON public.match_vanguard_profiles;
DROP POLICY IF EXISTS "Match partner can view profile"
  ON public.match_vanguard_profiles;
DROP POLICY IF EXISTS "Staff can delete match profiles"
  ON public.match_vanguard_profiles;

DROP POLICY IF EXISTS "Companies see interests they sent or received"
  ON public.match_vanguard_interests;
DROP POLICY IF EXISTS "Sender can cancel own interest"
  ON public.match_vanguard_interests;
DROP POLICY IF EXISTS "Staff can update interests"
  ON public.match_vanguard_interests;

DROP POLICY IF EXISTS "Anyone authenticated can read tags catalog"
  ON public.match_vanguard_tags;
DROP POLICY IF EXISTS "Only admin/cs/consultant manage tags catalog"
  ON public.match_vanguard_tags;

DROP POLICY IF EXISTS "Anyone authenticated can read profile tags"
  ON public.match_vanguard_profile_tags;
DROP POLICY IF EXISTS "Only admin/cs/consultant manage profile tags"
  ON public.match_vanguard_profile_tags;

DROP POLICY IF EXISTS "Anyone authenticated can read industries catalog"
  ON public.match_vanguard_industries;
DROP POLICY IF EXISTS "Only admin/cs/consultant manage industries catalog"
  ON public.match_vanguard_industries;

DROP POLICY IF EXISTS "Produtos visíveis com o profile pai"
  ON public.match_vanguard_profile_products;
DROP POLICY IF EXISTS "Dono e staff gerenciam produtos do perfil"
  ON public.match_vanguard_profile_products;

DROP POLICY IF EXISTS "Imagens visíveis com o profile pai"
  ON public.match_vanguard_product_images;
DROP POLICY IF EXISTS "Dono e staff gerenciam imagens do produto"
  ON public.match_vanguard_product_images;

-- ---------------------------------------------------------------------------
-- 4. Move tables to the match schema
-- ---------------------------------------------------------------------------

ALTER TABLE public.match_vanguard_profiles         SET SCHEMA match;
ALTER TABLE public.match_vanguard_interests        SET SCHEMA match;
ALTER TABLE public.match_vanguard_tags             SET SCHEMA match;
ALTER TABLE public.match_vanguard_profile_tags     SET SCHEMA match;
ALTER TABLE public.match_vanguard_industries       SET SCHEMA match;
ALTER TABLE public.match_vanguard_profile_products SET SCHEMA match;
ALTER TABLE public.match_vanguard_product_images   SET SCHEMA match;

-- ---------------------------------------------------------------------------
-- 5. Rename tables to drop the `_vanguard` prefix
-- ---------------------------------------------------------------------------

ALTER TABLE match.match_vanguard_profiles         RENAME TO profiles;
ALTER TABLE match.match_vanguard_interests        RENAME TO interests;
ALTER TABLE match.match_vanguard_tags             RENAME TO tags;
ALTER TABLE match.match_vanguard_profile_tags     RENAME TO profile_tags;
ALTER TABLE match.match_vanguard_industries       RENAME TO industries;
ALTER TABLE match.match_vanguard_profile_products RENAME TO profile_products;
ALTER TABLE match.match_vanguard_product_images   RENAME TO product_images;

-- Refresh table comments to reflect the new identity.
COMMENT ON TABLE match.profiles IS
  'Networking profile per company. Curated by owner; admins/cs/consultor can edit any.';
COMMENT ON TABLE match.interests IS
  'Match clicks. UNIQUE(from,to) prevents duplicates. Reciprocal pair auto-flips to mutual via trigger.';
COMMENT ON TABLE match.tags IS
  'Catálogo único de tags pro Match. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized.';
COMMENT ON TABLE match.profile_tags IS
  'N:N entre perfis e o catálogo de tags. Limite de 5 por perfil enforced via trigger.';
COMMENT ON TABLE match.industries IS
  'Catálogo único de indústrias pro Match. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized.';
COMMENT ON TABLE match.profile_products IS
  'Produtos/serviços de cada perfil. N produtos por profile.';
COMMENT ON TABLE match.product_images IS
  'Imagens por produto (até 8 enforcadas no front). A imagem com menor sort_order é a principal.';

-- The `categories` column on match.profiles is still DEPRECATED (kept for
-- backwards compat with anyone reading the old shape) — preserve that comment.
COMMENT ON COLUMN match.profiles.categories IS
  'DEPRECATED — substituído por match.profile_tags + match.tags. Mantido por compatibilidade.';

-- ---------------------------------------------------------------------------
-- 6. Recreate trigger functions in the match schema
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION match.detect_mutual_match()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = match, public, pg_temp
AS $$
DECLARE
  reciprocal_id UUID;
BEGIN
  SELECT id INTO reciprocal_id
  FROM match.interests
  WHERE from_company_id = NEW.to_company_id
    AND to_company_id = NEW.from_company_id
    AND id <> NEW.id
    AND status IN ('pending', 'mutual', 'contacted')
  LIMIT 1;

  IF reciprocal_id IS NOT NULL THEN
    UPDATE match.interests
       SET status = 'mutual',
           mutual_at = COALESCE(mutual_at, now())
     WHERE id IN (NEW.id, reciprocal_id);
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION match.revert_mutual_on_cancel()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = match, public, pg_temp
AS $$
BEGIN
  IF OLD.status = 'mutual' THEN
    UPDATE match.interests
       SET status = 'pending',
           mutual_at = NULL
     WHERE from_company_id = OLD.to_company_id
       AND to_company_id   = OLD.from_company_id;
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION match.enforce_tags_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = match, pg_temp
AS $$
DECLARE
  current_count INTEGER;
BEGIN
  SELECT count(*) INTO current_count
  FROM match.profile_tags
  WHERE profile_id = NEW.profile_id;

  IF current_count >= 5 THEN
    RAISE EXCEPTION 'Máximo de 5 tags por perfil atingido';
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Reattach triggers to the moved tables
-- ---------------------------------------------------------------------------

CREATE TRIGGER detect_mutual_match_after_insert
  AFTER INSERT ON match.interests
  FOR EACH ROW EXECUTE FUNCTION match.detect_mutual_match();

CREATE TRIGGER revert_mutual_on_cancel_trg
  AFTER DELETE ON match.interests
  FOR EACH ROW EXECUTE FUNCTION match.revert_mutual_on_cancel();

CREATE TRIGGER trg_enforce_tags_limit
  BEFORE INSERT ON match.profile_tags
  FOR EACH ROW EXECUTE FUNCTION match.enforce_tags_limit();

-- The set_updated_at triggers reference public.update_updated_at_column(),
-- which is a generic helper and stays in public. The triggers themselves
-- traveled with the tables in step 4; verify they're still attached.
-- (No DDL needed; documenting for the reader.)

-- ---------------------------------------------------------------------------
-- 8. Recreate RLS policies against the new names
-- ---------------------------------------------------------------------------

ALTER TABLE match.profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.interests        ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.tags             ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.profile_tags     ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.industries       ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.profile_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.product_images   ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "Anyone authenticated can view published profiles"
  ON match.profiles FOR SELECT TO authenticated
  USING (
    is_published = true
    OR public.is_internal_staff(auth.uid())
    OR company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Client can insert own match profile"
  ON match.profiles FOR INSERT TO authenticated
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR public.is_internal_staff(auth.uid())
  );

CREATE POLICY "Client can update own match profile, staff any"
  ON match.profiles FOR UPDATE TO authenticated
  USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR public.is_internal_staff(auth.uid())
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR public.is_internal_staff(auth.uid())
  );

CREATE POLICY "Match partner can view profile"
  ON match.profiles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM match.interests i
      WHERE (i.from_company_id = match.profiles.company_id
              AND i.to_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
         OR (i.to_company_id   = match.profiles.company_id
              AND i.from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
    )
  );

CREATE POLICY "Staff can delete match profiles"
  ON match.profiles FOR DELETE TO authenticated
  USING (public.is_internal_staff(auth.uid()));

-- interests (INSERT still flows through edge function w/ service role — no client policy)
CREATE POLICY "Companies see interests they sent or received"
  ON match.interests FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR to_company_id   IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Sender can cancel own interest"
  ON match.interests FOR DELETE TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Staff can update interests"
  ON match.interests FOR UPDATE TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- tags catalog
CREATE POLICY "Anyone authenticated can read tags catalog"
  ON match.tags FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Only admin/cs/consultant manage tags catalog"
  ON match.tags FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

-- profile_tags
CREATE POLICY "Anyone authenticated can read profile tags"
  ON match.profile_tags FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Only admin/cs/consultant manage profile tags"
  ON match.profile_tags FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

-- industries catalog
CREATE POLICY "Anyone authenticated can read industries catalog"
  ON match.industries FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Only admin/cs/consultant manage industries catalog"
  ON match.industries FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

-- profile_products
CREATE POLICY "Produtos visíveis com o profile pai"
  ON match.profile_products FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_products.profile_id
        AND (p.is_published = true
             OR public.is_internal_staff(auth.uid())
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
    )
  );

CREATE POLICY "Dono e staff gerenciam produtos do perfil"
  ON match.profile_products FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_products.profile_id
        AND (public.is_internal_staff(auth.uid())
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_products.profile_id
        AND (public.is_internal_staff(auth.uid())
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
    )
  );

-- product_images
CREATE POLICY "Imagens visíveis com o profile pai"
  ON match.product_images FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM match.profile_products pr
      JOIN match.profiles p ON p.id = pr.profile_id
      WHERE pr.id = match.product_images.product_id
        AND (p.is_published = true
             OR public.is_internal_staff(auth.uid())
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
    )
  );

CREATE POLICY "Dono e staff gerenciam imagens do produto"
  ON match.product_images FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM match.profile_products pr
      JOIN match.profiles p ON p.id = pr.profile_id
      WHERE pr.id = match.product_images.product_id
        AND (public.is_internal_staff(auth.uid())
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM match.profile_products pr
      JOIN match.profiles p ON p.id = pr.profile_id
      WHERE pr.id = match.product_images.product_id
        AND (public.is_internal_staff(auth.uid())
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- 9. Grants (mirror what core/maestro received)
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA match
  TO authenticated, service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA match
  TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA match
  GRANT ALL ON TABLES TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA match
  GRANT ALL ON SEQUENCES TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION match.detect_mutual_match()    TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION match.revert_mutual_on_cancel() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION match.enforce_tags_limit()      TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 10. Expose the schema to PostgREST
-- ---------------------------------------------------------------------------
-- The local stack reads exposed schemas from supabase/config.toml `[api] schemas`.
-- Production is managed via ALTER ROLE authenticator (the role PostgREST uses).
-- Reads pgrst.db_schemas from pg_roles.rolconfig (the custom GUC is only
-- visible to authenticator sessions, NOT to the postgres session running this
-- migration — pg_settings would return NULL here). Append 'match' if missing;
-- preserve every other schema already exposed.

DO $$
DECLARE
  cfg          text[];
  existing     text;
  new_setting  text;
BEGIN
  SELECT rolconfig INTO cfg FROM pg_roles WHERE rolname = 'authenticator';

  SELECT split_part(item, '=', 2) INTO existing
    FROM unnest(COALESCE(cfg, ARRAY[]::text[])) AS item
   WHERE item LIKE 'pgrst.db_schemas=%';

  IF existing IS NULL OR existing = '' THEN
    -- Fallback only if the GUC was never set. Mirrors the prod-current list.
    new_setting := 'public, shared, maestro, core, leads, atlas, match';
  ELSIF position('match' IN existing) > 0 THEN
    new_setting := existing;
  ELSE
    new_setting := existing || ', match';
  END IF;

  EXECUTE format('ALTER ROLE authenticator SET pgrst.db_schemas = %L', new_setting);
END
$$;

NOTIFY pgrst, 'reload config';

COMMIT;
