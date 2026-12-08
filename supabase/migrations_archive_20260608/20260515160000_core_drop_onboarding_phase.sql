-- =========================================================================
-- CORE — drop the "Onboarding" phase, merging its content into Imersão.
--
-- The standalone Onboarding fase no longer exists in the UI: Sua entrevista,
-- Documentos do negócio and Líderes do seu time now all live inside Imersão
-- (the leader-interview kanban is nested inside the Líderes card).
--
-- Reverses 20260512224010_core_onboarding_phase.sql:
-- - Bump any cycles still on 'onboarding' back to 'imersao'.
-- - Bump any artifacts tagged with 'onboarding' to 'imersao'.
-- - Drop 'onboarding' from the CHECK list on both tables.
-- - Reset DEFAULT for cycles.current_fase back to 'imersao'.
-- =========================================================================

UPDATE core.cycles SET current_fase = 'imersao' WHERE current_fase = 'onboarding';
UPDATE core.artifacts SET fase = 'imersao' WHERE fase = 'onboarding';

ALTER TABLE core.cycles
  ALTER COLUMN current_fase SET DEFAULT 'imersao';

ALTER TABLE core.cycles
  DROP CONSTRAINT IF EXISTS cycles_current_fase_check;

ALTER TABLE core.cycles
  ADD CONSTRAINT cycles_current_fase_check
  CHECK (current_fase IN (
    'imersao',
    'diagnostico',
    'priorizacao',
    'arquitetura',
    'execucao_guiada',
    'controle',
    'consolidacao'
  ));

ALTER TABLE core.artifacts
  DROP CONSTRAINT IF EXISTS artifacts_fase_check;

ALTER TABLE core.artifacts
  ADD CONSTRAINT artifacts_fase_check
  CHECK (fase IN (
    'imersao',
    'diagnostico',
    'priorizacao',
    'arquitetura',
    'execucao_guiada',
    'controle',
    'consolidacao'
  ));
