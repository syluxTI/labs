-- ============================================================================
-- Match Vanguard: catálogo centralizado de tags
-- ============================================================================
--
-- Tira o campo livre `categories TEXT[]` do controle de cada cliente e centraliza
-- num catálogo (match_vanguard_tags) gerenciado só por admin/CS/consultor.
-- Cada perfil aponta pras tags via N:N (match_vanguard_profile_tags), com limite
-- de 5 tags por perfil enforced por trigger.
--
-- A coluna match_vanguard_profiles.categories continua existindo (DEPRECATED)
-- pra não quebrar consumidores externos. O frontend para de escrever nela.

-- =========================================================================
-- 1. Catálogo de tags
-- =========================================================================

CREATE TABLE public.match_vanguard_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  name_normalized TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT match_vanguard_tags_name_normalized_check
    CHECK (name_normalized = lower(btrim(name)) AND name_normalized <> '')
);

CREATE INDEX idx_match_vanguard_tags_name_normalized
  ON public.match_vanguard_tags(name_normalized);

-- =========================================================================
-- 2. Relação N:N perfil ↔ tag
-- =========================================================================

CREATE TABLE public.match_vanguard_profile_tags (
  profile_id UUID NOT NULL REFERENCES public.match_vanguard_profiles(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.match_vanguard_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, tag_id)
);

CREATE INDEX idx_match_vanguard_profile_tags_tag
  ON public.match_vanguard_profile_tags(tag_id);

-- =========================================================================
-- 3. Helper: papéis autorizados a gerenciar tags
-- =========================================================================

CREATE OR REPLACE FUNCTION public.can_manage_match_tags(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'cs', 'consultant')
  )
$$;

-- =========================================================================
-- 4. Trigger: limite de 5 tags por perfil
-- =========================================================================

CREATE OR REPLACE FUNCTION public.enforce_match_tags_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  current_count INTEGER;
BEGIN
  SELECT count(*) INTO current_count
  FROM public.match_vanguard_profile_tags
  WHERE profile_id = NEW.profile_id;

  IF current_count >= 5 THEN
    RAISE EXCEPTION 'Máximo de 5 tags por perfil atingido';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_match_tags_limit
  BEFORE INSERT ON public.match_vanguard_profile_tags
  FOR EACH ROW EXECUTE FUNCTION public.enforce_match_tags_limit();

-- =========================================================================
-- 5. RLS
-- =========================================================================

ALTER TABLE public.match_vanguard_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_vanguard_profile_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read tags catalog"
  ON public.match_vanguard_tags FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Anyone authenticated can read profile tags"
  ON public.match_vanguard_profile_tags FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Only admin/cs/consultant manage tags catalog"
  ON public.match_vanguard_tags FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

CREATE POLICY "Only admin/cs/consultant manage profile tags"
  ON public.match_vanguard_profile_tags FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

-- =========================================================================
-- 6. Backfill a partir de match_vanguard_profiles.categories
-- =========================================================================

-- Popula o catálogo com cada categoria existente (deduplicado case-insensitive)
INSERT INTO public.match_vanguard_tags (name, name_normalized)
SELECT DISTINCT ON (lower(btrim(cat)))
       btrim(cat) AS name,
       lower(btrim(cat)) AS name_normalized
FROM public.match_vanguard_profiles, unnest(categories) AS cat
WHERE btrim(cat) <> ''
ON CONFLICT (name_normalized) DO NOTHING;

-- Popula a join table (até 5 tags por perfil — pega as primeiras do array)
INSERT INTO public.match_vanguard_profile_tags (profile_id, tag_id)
SELECT DISTINCT p.id, t.id
FROM (
  SELECT id, unnest(categories[1:5]) AS cat
  FROM public.match_vanguard_profiles
) AS p
JOIN public.match_vanguard_tags t
  ON t.name_normalized = lower(btrim(p.cat))
WHERE btrim(p.cat) <> ''
ON CONFLICT DO NOTHING;

-- Marca categories como deprecated (não dropa pra não quebrar consumidores).
COMMENT ON COLUMN public.match_vanguard_profiles.categories IS
  'DEPRECATED — substituído por match_vanguard_profile_tags + match_vanguard_tags. Mantido por compatibilidade.';

COMMENT ON TABLE public.match_vanguard_tags IS
  'Catálogo único de tags pro Match Vanguard. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized.';

COMMENT ON TABLE public.match_vanguard_profile_tags IS
  'N:N entre perfis e o catálogo de tags. Limite de 5 por perfil enforced via trigger.';
