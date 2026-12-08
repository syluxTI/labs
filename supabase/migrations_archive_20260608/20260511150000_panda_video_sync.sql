-- Panda Video sync: schema additions
-- =====================================
-- Allows the sync-panda-videos edge function to map Panda folders to trilha
-- modules (panda_folder_id) and upsert lessons idempotently keyed by the
-- video's Panda ID (panda_video_id).

ALTER TABLE trilha_modulos
  ADD COLUMN IF NOT EXISTS panda_folder_id TEXT;

ALTER TABLE trilha_aulas
  ADD COLUMN IF NOT EXISTS panda_video_id TEXT;

-- Backfill panda_video_id from existing embed URLs.
-- URL format: https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v={UUID}
UPDATE trilha_aulas
SET panda_video_id = substring(panda_video_url FROM '[?&]v=([A-Za-z0-9-]+)')
WHERE panda_video_id IS NULL
  AND panda_video_url IS NOT NULL;

-- Same Panda video can legitimately appear in multiple modulos (shared
-- lessons across programs like Vanguard I.E). Uniqueness is per (module, video).
CREATE UNIQUE INDEX IF NOT EXISTS uq_trilha_aulas_module_panda_video
  ON trilha_aulas(module_id, panda_video_id)
  WHERE panda_video_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trilha_aulas_panda_video_id
  ON trilha_aulas(panda_video_id)
  WHERE panda_video_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trilha_modulos_panda_folder
  ON trilha_modulos(panda_folder_id)
  WHERE panda_folder_id IS NOT NULL;

COMMENT ON COLUMN trilha_modulos.panda_folder_id IS
  'Panda Video folder UUID. Set this to enable auto-sync of lessons from that folder via the sync-panda-videos edge function.';

COMMENT ON COLUMN trilha_aulas.panda_video_id IS
  'Panda Video ID. Unique per (module_id, panda_video_id) — same video may appear in multiple modules.';
