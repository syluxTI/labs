-- ============================================================================
-- Match: team levels + branding settings
-- ============================================================================
--
-- match.team — 3-tier permissions DENTRO do Match (ortogonal ao role global):
--   super_admin: gerencia team (promove/rebaixa/remove) + branding + tudo
--   admin:       branding + membros/matches/indicações/perfis/notificações
--   moderator:   só notificações + perfis
--
-- match.branding — singleton (1 row) com customizações visuais do Match
-- (logo, cores). Aplicado via CSS vars no .match-theme. Não afeta outros
-- produtos (Vanguard/Core/Maestro/Atlas têm seus próprios themes).

BEGIN;

CREATE TYPE match.team_level AS ENUM ('super_admin', 'admin', 'moderator');

CREATE TABLE IF NOT EXISTS match.team (
  user_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  level       match.team_level NOT NULL,
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes       TEXT
);

CREATE INDEX idx_match_team_level ON match.team(level);

CREATE OR REPLACE FUNCTION match.has_level(p_user_id UUID, p_min_level match.team_level)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM match.team t
    WHERE t.user_id = p_user_id
      AND CASE p_min_level
        WHEN 'moderator'::match.team_level THEN t.level IN ('moderator','admin','super_admin')
        WHEN 'admin'::match.team_level     THEN t.level IN ('admin','super_admin')
        WHEN 'super_admin'::match.team_level THEN t.level = 'super_admin'
      END
  );
$$;

ALTER TABLE match.team ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team members read team"
  ON match.team FOR SELECT TO authenticated
  USING (match.has_level(auth.uid(), 'moderator'::match.team_level));

CREATE POLICY "Super admin manages team"
  ON match.team FOR ALL TO authenticated
  USING (match.has_level(auth.uid(), 'super_admin'::match.team_level))
  WITH CHECK (match.has_level(auth.uid(), 'super_admin'::match.team_level));

GRANT SELECT, INSERT, UPDATE, DELETE ON match.team TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION match.has_level TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS match.branding (
  id              BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  logo_url        TEXT,
  sidebar_bg      TEXT,
  canvas_bg       TEXT,
  primary_color   TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO match.branding (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION match.touch_branding_updated()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_match_branding_touch
  BEFORE UPDATE ON match.branding
  FOR EACH ROW EXECUTE FUNCTION match.touch_branding_updated();

ALTER TABLE match.branding ENABLE ROW LEVEL SECURITY;

CREATE POLICY "All authenticated read branding"
  ON match.branding FOR SELECT TO authenticated USING (true);

CREATE POLICY "Anon read branding"
  ON match.branding FOR SELECT TO anon USING (true);

CREATE POLICY "Admin manages branding"
  ON match.branding FOR UPDATE TO authenticated
  USING (match.has_level(auth.uid(), 'admin'::match.team_level))
  WITH CHECK (match.has_level(auth.uid(), 'admin'::match.team_level));

GRANT SELECT ON match.branding TO authenticated, anon, service_role;
GRANT UPDATE ON match.branding TO authenticated, service_role;

INSERT INTO match.team (user_id, level, granted_by, notes)
SELECT
  ur.user_id,
  'super_admin'::match.team_level,
  NULL,
  'seeded from global app_role=admin'
FROM public.user_roles ur
WHERE ur.role = 'admin'::public.app_role
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
