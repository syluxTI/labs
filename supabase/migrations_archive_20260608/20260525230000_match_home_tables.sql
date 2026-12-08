-- ============================================================================
-- BRL Match — tabelas que suportam a home do cliente
-- ============================================================================
--   1) match.profile_views        — tracking de visualizações de perfil
--   2) match.banners              — banners agendados pelo admin (sidebar home)
--   3) match.featured_companies   — empresas em destaque (paid; agendado)
--   4) match.company_recommendations — indicações Match → externos
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1) match.profile_views
-- ============================================================================
CREATE TABLE IF NOT EXISTS match.profile_views (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES match.profiles(id) ON DELETE CASCADE,
  viewer_user_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  viewer_company_id uuid REFERENCES shared.companies(id) ON DELETE SET NULL,
  source            text,
  viewed_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_match_profile_views_profile
  ON match.profile_views (profile_id, viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_match_profile_views_viewer
  ON match.profile_views (viewer_user_id, viewed_at DESC);

ALTER TABLE match.profile_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profile owner reads own views"
  ON match.profile_views FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_views.profile_id
        AND (
          public.is_internal_staff(auth.uid())
          OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
        )
    )
  );

CREATE POLICY "Authenticated inserts views"
  ON match.profile_views FOR INSERT TO authenticated
  WITH CHECK (viewer_user_id IS NULL OR viewer_user_id = auth.uid());

CREATE POLICY "Match admin manages views"
  ON match.profile_views FOR ALL TO authenticated
  USING (match.has_level(auth.uid(), 'admin'::match.team_level))
  WITH CHECK (match.has_level(auth.uid(), 'admin'::match.team_level));

-- ============================================================================
-- 2) match.banners
-- ============================================================================
CREATE TABLE IF NOT EXISTS match.banners (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title        text NOT NULL,
  description  text,
  image_url    text,
  cta_label    text NOT NULL DEFAULT 'Saber mais',
  cta_url      text,
  starts_at    timestamptz NOT NULL DEFAULT now(),
  ends_at      timestamptz,
  sort_order   int NOT NULL DEFAULT 0,
  active       boolean NOT NULL DEFAULT true,
  created_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_match_banners_window
  ON match.banners (starts_at, ends_at) WHERE active;

CREATE OR REPLACE FUNCTION match.touch_banners_updated()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_match_banners_updated ON match.banners;
CREATE TRIGGER trg_match_banners_updated
  BEFORE UPDATE ON match.banners
  FOR EACH ROW EXECUTE FUNCTION match.touch_banners_updated();

ALTER TABLE match.banners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Any match user reads active banners"
  ON match.banners FOR SELECT TO authenticated
  USING (
    active
    AND starts_at <= now()
    AND (ends_at IS NULL OR ends_at >= now())
  );

CREATE POLICY "Match admin manages banners"
  ON match.banners FOR ALL TO authenticated
  USING (match.has_level(auth.uid(), 'admin'::match.team_level))
  WITH CHECK (match.has_level(auth.uid(), 'admin'::match.team_level));

-- ============================================================================
-- 3) match.featured_companies
-- ============================================================================
-- Schedule: o admin agenda janelas de destaque pra empresas no Match.
-- O cliente paga fora da plataforma; admin cria a entrada com starts_at/ends_at.
CREATE TABLE IF NOT EXISTS match.featured_companies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  starts_at   timestamptz NOT NULL DEFAULT now(),
  ends_at     timestamptz,
  sort_order  int NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  notes       text,
  created_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_match_featured_window
  ON match.featured_companies (starts_at, ends_at) WHERE active;

CREATE INDEX IF NOT EXISTS idx_match_featured_company
  ON match.featured_companies (company_id);

CREATE OR REPLACE FUNCTION match.touch_featured_updated()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_match_featured_updated ON match.featured_companies;
CREATE TRIGGER trg_match_featured_updated
  BEFORE UPDATE ON match.featured_companies
  FOR EACH ROW EXECUTE FUNCTION match.touch_featured_updated();

ALTER TABLE match.featured_companies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Any match user reads active featured"
  ON match.featured_companies FOR SELECT TO authenticated
  USING (
    active
    AND starts_at <= now()
    AND (ends_at IS NULL OR ends_at >= now())
  );

CREATE POLICY "Match admin manages featured"
  ON match.featured_companies FOR ALL TO authenticated
  USING (match.has_level(auth.uid(), 'admin'::match.team_level))
  WITH CHECK (match.has_level(auth.uid(), 'admin'::match.team_level));

-- ============================================================================
-- 4) match.company_recommendations
-- ============================================================================
-- Indicação = empresa A do Match recomenda empresa B do Match para
-- uma pessoa EXTERNA (não-Match). B recebe "Indicação Pendente"; pode
-- aceitar (ex: top-of-mind, follow-up) ou recusar.
CREATE TABLE IF NOT EXISTS match.company_recommendations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_company_id uuid NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  to_company_id   uuid NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  target_name     text NOT NULL,
  target_contact  text,
  note            text,
  status          text NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','accepted','declined')),
  created_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  responded_at    timestamptz,
  CHECK (from_company_id <> to_company_id)
);

CREATE INDEX IF NOT EXISTS idx_match_recs_to_status
  ON match.company_recommendations (to_company_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_match_recs_from
  ON match.company_recommendations (from_company_id, created_at DESC);

ALTER TABLE match.company_recommendations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Sender and receiver read recommendations"
  ON match.company_recommendations FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR to_company_id   IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Sender creates recommendation"
  ON match.company_recommendations FOR INSERT TO authenticated
  WITH CHECK (
    from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND created_by = auth.uid()
  );

CREATE POLICY "Receiver updates status"
  ON match.company_recommendations FOR UPDATE TO authenticated
  USING (
    to_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR public.is_internal_staff(auth.uid())
  )
  WITH CHECK (
    to_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR public.is_internal_staff(auth.uid())
  );

CREATE POLICY "Match admin manages recommendations"
  ON match.company_recommendations FOR DELETE TO authenticated
  USING (match.has_level(auth.uid(), 'admin'::match.team_level));

-- ============================================================================
-- Grants
-- ============================================================================
GRANT ALL ON match.profile_views          TO authenticated, service_role;
GRANT ALL ON match.banners                TO authenticated, service_role;
GRANT ALL ON match.featured_companies     TO authenticated, service_role;
GRANT ALL ON match.company_recommendations TO authenticated, service_role;

COMMIT;
