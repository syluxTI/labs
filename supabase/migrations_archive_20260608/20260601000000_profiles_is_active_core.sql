-- Per-product CORE availability flag for consultants.
--
-- `profiles.is_active` is semantically a VANGUARD switch: it gates the
-- `assign-consultant` distribution and the `useConsulting` selectors. Marking a
-- CORE consultant inactive there (to stop Vanguard assignments) also hid them
-- from the CORE agenda, which reused the same flag. Conversely, Vanguard-only
-- consultants stayed visible in CORE.
--
-- This adds a dedicated CORE flag so each product controls visibility on its own:
--   profiles.is_active       -> available in Vanguard (unchanged)
--   profiles.is_active_core  -> visible in the CORE agenda (new; default true)
--
-- `public.profiles` is a compat view (SELECT *) over `shared.profiles`, so the
-- column goes on the base table and the view is recreated to surface it.
ALTER TABLE shared.profiles
  ADD COLUMN IF NOT EXISTS is_active_core BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN shared.profiles.is_active_core IS
  'Visibilidade do consultor na agenda do CORE. Independente de is_active (que controla a disponibilidade no Vanguard).';

-- Recreate the compat view so SELECT * picks up the new column (the new column
-- is appended last, which CREATE OR REPLACE VIEW allows).
CREATE OR REPLACE VIEW public.profiles
  WITH (security_invoker = true)
  AS SELECT * FROM shared.profiles;

-- Backfill: Luiza Coutinho atua só no Vanguard — esconder na agenda do CORE.
UPDATE shared.profiles
  SET is_active_core = false
  WHERE email = 'luizacoutinho@brleducacao.com.br';
