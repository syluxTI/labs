-- ============================================================================
-- BRL Match: coluna place_ra (Região Administrativa do DF)
-- ============================================================================
-- Detectada automaticamente do google_place_address no momento do save
-- via helper detectBrasiliaRA() no front (src/components/brl-match/brasilia-ras.ts).

ALTER TABLE public.match_vanguard_profiles
  ADD COLUMN place_ra TEXT;

COMMENT ON COLUMN public.match_vanguard_profiles.place_ra IS
  'Região Administrativa de Brasília-DF detectada automaticamente do
   google_place_address no momento do save. Null pra empresas fora do DF
   ou quando a detecção não identificou nenhuma RA.';
