-- AlpaClass sync: schema additions
-- =================================
-- AlpaClass model:
--   content (curso) → modules → lessons
-- Vanguard model:
--   trilha_modulos → trilha_aulas
--
-- We flatten content+module into a single trilha_modulos row (with the
-- content_id stored for reference and module_id as the dedupe key).

ALTER TABLE trilha_modulos
  ADD COLUMN IF NOT EXISTS alpaclass_content_id BIGINT,
  ADD COLUMN IF NOT EXISTS alpaclass_module_id BIGINT;

ALTER TABLE trilha_aulas
  ADD COLUMN IF NOT EXISTS alpaclass_lesson_id BIGINT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_trilha_modulos_alpaclass_module
  ON trilha_modulos(alpaclass_module_id)
  WHERE alpaclass_module_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_trilha_aulas_alpaclass_lesson
  ON trilha_aulas(alpaclass_lesson_id)
  WHERE alpaclass_lesson_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trilha_modulos_alpaclass_content
  ON trilha_modulos(alpaclass_content_id)
  WHERE alpaclass_content_id IS NOT NULL;

COMMENT ON COLUMN trilha_modulos.alpaclass_module_id IS
  'AlpaClass module ID — unique key used by sync-alpaclass for idempotent updates.';

COMMENT ON COLUMN trilha_modulos.alpaclass_content_id IS
  'AlpaClass content (course) ID — for reference. Multiple modulos may share a content_id.';

COMMENT ON COLUMN trilha_aulas.alpaclass_lesson_id IS
  'AlpaClass lesson ID — unique key used by sync-alpaclass for idempotent updates.';
