-- ============================================================================
-- BRL Match: catálogo de indústrias
-- ============================================================================
--
-- Mesmo padrão do catálogo de tags (match_vanguard_tags), mas para indústrias.
-- Cada perfil aponta para no máximo uma indústria via FK direta (industry_id).
-- O catálogo é gerenciado apenas por admin/cs/consultor (mesma helper
-- can_manage_match_tags reaproveitada).

-- =========================================================================
-- 1. Catálogo de indústrias
-- =========================================================================

CREATE TABLE public.match_vanguard_industries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  name_normalized TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT match_vanguard_industries_name_normalized_check
    CHECK (name_normalized = lower(btrim(name)) AND name_normalized <> '')
);

CREATE INDEX idx_match_vanguard_industries_name_normalized
  ON public.match_vanguard_industries(name_normalized);

-- =========================================================================
-- 2. FK no perfil (1:1, indústria opcional)
-- =========================================================================

ALTER TABLE public.match_vanguard_profiles
  ADD COLUMN industry_id UUID
    REFERENCES public.match_vanguard_industries(id) ON DELETE SET NULL;

CREATE INDEX idx_match_vanguard_profiles_industry
  ON public.match_vanguard_profiles(industry_id);

-- =========================================================================
-- 3. RLS
-- =========================================================================

ALTER TABLE public.match_vanguard_industries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read industries catalog"
  ON public.match_vanguard_industries FOR SELECT TO authenticated
  USING (true);

-- Reaproveita o helper can_manage_match_tags: mesmas roles (admin/cs/consultor)
-- gerenciam tags E indústrias.
CREATE POLICY "Only admin/cs/consultant manage industries catalog"
  ON public.match_vanguard_industries FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

COMMENT ON TABLE public.match_vanguard_industries IS
  'Catálogo único de indústrias pro BRL Match. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized.';

COMMENT ON COLUMN public.match_vanguard_profiles.industry_id IS
  'Indústria do perfil (opcional). FK pra match_vanguard_industries.';
