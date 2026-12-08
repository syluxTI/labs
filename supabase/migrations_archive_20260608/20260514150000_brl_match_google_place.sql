-- ============================================================================
-- BRL Match: localização da empresa via Google Maps
-- ============================================================================
-- Quatro campos pra guardar a empresa que o CS selecionou no Google Maps via
-- o picker (que reusa a infra do Maestro: edge function + Apify Places). O
-- url é o link público do Maps pra exibir como "Ver no Google Maps".

ALTER TABLE public.match_vanguard_profiles
  ADD COLUMN google_place_id TEXT,
  ADD COLUMN google_place_name TEXT,
  ADD COLUMN google_place_address TEXT,
  ADD COLUMN google_place_url TEXT;

COMMENT ON COLUMN public.match_vanguard_profiles.google_place_id IS
  'Apify placeId/fid da empresa selecionada no Google Maps. Referência canônica pra re-fetch.';
COMMENT ON COLUMN public.match_vanguard_profiles.google_place_url IS
  'URL pública do Google Maps — link "Ver no Maps" exibido no perfil.';
