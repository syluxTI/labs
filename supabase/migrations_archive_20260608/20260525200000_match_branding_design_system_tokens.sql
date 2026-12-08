-- ============================================================================
-- Match: design system tokens (paleta navy + 3 logos)
-- ============================================================================
-- Estende match.branding com:
--   - 3 URLs de logo (clara/escura/ícone)
--   - tokens granulares de cor (navy primary, hover, greys, page bg, border, success)
--   - tagline editável

BEGIN;

ALTER TABLE match.branding
  ADD COLUMN IF NOT EXISTS logo_light_url     TEXT,
  ADD COLUMN IF NOT EXISTS logo_dark_url      TEXT,
  ADD COLUMN IF NOT EXISTS icon_url           TEXT,
  ADD COLUMN IF NOT EXISTS tagline            TEXT,
  ADD COLUMN IF NOT EXISTS navy_color         TEXT,
  ADD COLUMN IF NOT EXISTS navy_light_color   TEXT,
  ADD COLUMN IF NOT EXISTS grey_medium_color  TEXT,
  ADD COLUMN IF NOT EXISTS grey_shadow_color  TEXT,
  ADD COLUMN IF NOT EXISTS page_bg_color      TEXT,
  ADD COLUMN IF NOT EXISTS border_color       TEXT,
  ADD COLUMN IF NOT EXISTS success_color      TEXT;

COMMIT;
