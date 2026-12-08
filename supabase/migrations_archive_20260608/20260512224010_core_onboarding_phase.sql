-- =========================================================================
-- CORE — insert an "Onboarding" phase before Imersão.
--
-- Onboarding holds the entrevistas (dono + líderes) and lets the owner
-- start registering leader contacts before their own interview is done.
-- Imersão keeps existing for now (its content is TBD).
--
-- - core.cycles.current_fase: add 'onboarding' to the CHECK list and make
--   it the new DEFAULT for fresh cycles.
-- - core.artifacts.fase: same — artifacts produced during onboarding
--   should be taggable with the new fase value.
-- - Bump every currently-imersao cycle to 'onboarding' so the test
--   engagement lands in the new starting phase. (Production runs of CORE
--   haven't reached imersao on any real engagement yet — all 'imersao'
--   rows today are dev seed.)
-- =========================================================================

ALTER TABLE core.cycles
  DROP CONSTRAINT IF EXISTS cycles_current_fase_check;

ALTER TABLE core.cycles
  ADD CONSTRAINT cycles_current_fase_check
  CHECK (current_fase IN (
    'onboarding',
    'imersao',
    'diagnostico',
    'priorizacao',
    'arquitetura',
    'execucao_guiada',
    'controle',
    'consolidacao'
  ));

ALTER TABLE core.cycles
  ALTER COLUMN current_fase SET DEFAULT 'onboarding';

ALTER TABLE core.artifacts
  DROP CONSTRAINT IF EXISTS artifacts_fase_check;

ALTER TABLE core.artifacts
  ADD CONSTRAINT artifacts_fase_check
  CHECK (fase IN (
    'onboarding',
    'imersao',
    'diagnostico',
    'priorizacao',
    'arquitetura',
    'execucao_guiada',
    'controle',
    'consolidacao'
  ));

-- Bump existing imersao cycles to onboarding (dev seed only — entrevistas
-- now live in the onboarding fase).
UPDATE core.cycles SET current_fase = 'onboarding' WHERE current_fase = 'imersao';
